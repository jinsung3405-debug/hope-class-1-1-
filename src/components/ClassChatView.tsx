import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CornerDownRight,
  Flag,
  Megaphone,
  Reply,
  Send,
  ShieldCheck,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import { submitReport } from '../lib/apiClient';
import { validateRespectfulText } from '../lib/contentFilter';
import {
  deleteSupabaseChatMessage,
  fetchSupabaseChatMessages,
  getSupabaseClient,
  sendSupabaseChatMessage,
  toggleSupabaseChatReaction,
} from '../lib/supabaseClient';
import {
  ALLOWED_CHAT_REACTIONS,
  REPORT_REASONS,
  type ChatMessage,
  type ChatReactionEmoji,
  type ChatReactionSummary,
  type ClassNotice,
  type ReportReason,
  type SessionUser,
} from '../types/counsel';

interface ClassChatViewProps {
  user: SessionUser;
  notice: ClassNotice | null;
  onNoticeChange: (next: ClassNotice | null) => void;
}

function formatChatTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ko-KR', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatChatDateLabel(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
}

export function ClassChatView({ user, notice, onNoticeChange }: ClassChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [onlineCount, setOnlineCount] = useState(1);
  const [connectionState, setConnectionState] = useState<
    'connecting' | 'connected' | 'reconnecting'
  >('connecting');
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [openPickerMsgId, setOpenPickerMsgId] = useState<number | null>(null);
  const [reportingMsgId, setReportingMsgId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [typingAliases, setTypingAliases] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const listBottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const scrollToBottom = useCallback(() => {
    listBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  useEffect(() => {
    if (user.backend === 'supabase') {
      const supabase = getSupabaseClient();
      if (!supabase) return;

      let active = true;
      setConnectionState('connecting');

      const loadInitial = async () => {
        try {
          const list = await fetchSupabaseChatMessages(user.anonId);
          if (active) {
            setMessages(list);
            setConnectionState('connected');
          }
        } catch (err) {
          if (active) {
            setError(
              err instanceof Error ? err.message : '실시간 채팅을 불러오지 못했습니다.'
            );
          }
        }
      };
      void loadInitial();

      const channel = supabase
        .channel('class-chat-room', {
          config: { presence: { key: user.anonId } },
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'class_chat_messages' },
          () => {
            void loadInitial();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'class_chat_reactions' },
          () => {
            void loadInitial();
          }
        )
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState();
          setOnlineCount(Math.max(1, Object.keys(state).length));
        })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          const p = payload as { alias?: string; isTyping?: boolean; anonId?: string };
          if (!p.alias || p.anonId === user.anonId) return;
          setTypingAliases((prev) => {
            if (p.isTyping) {
              return prev.includes(p.alias!) ? prev : [...prev, p.alias!];
            }
            return prev.filter((a) => a !== p.alias);
          });
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            setConnectionState('connected');
            await channel.track({ alias: user.alias });
          }
        });

      return () => {
        active = false;
        void supabase.removeChannel(channel);
      };
    }

    let disposed = false;
    let attempt = 0;

    const connectWebSocket = () => {
      if (disposed) return;
      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/chat`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        ws.send(JSON.stringify({ type: 'auth', token: user.token }));
      };

      ws.onmessage = (event) => {
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(event.data as string) as Record<string, unknown>;
        } catch {
          return;
        }

        if (payload.type === 'chat:init') {
          setConnectionState('connected');
          setError(null);
          const list = Array.isArray(payload.messages)
            ? (payload.messages as ChatMessage[])
            : [];
          setMessages(list);
          if (typeof payload.onlineCount === 'number') {
            setOnlineCount(payload.onlineCount);
          }
          if ('notice' in payload) {
            onNoticeChange((payload.notice as ClassNotice | null) ?? null);
          }
          return;
        }

        if (payload.type === 'notice:updated') {
          onNoticeChange((payload.notice as ClassNotice | null) ?? null);
          return;
        }

        if (payload.type === 'chat:message:created') {
          const incoming = payload.message as ChatMessage | undefined;
          if (!incoming) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
          return;
        }

        if (payload.type === 'chat:reaction:updated') {
          const messageId = payload.messageId as number;
          const reactions = (payload.reactions as ChatReactionSummary[]) || [];
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, reactions } : m))
          );
          return;
        }

        if (payload.type === 'chat:message:deleted') {
          const messageId = payload.messageId as number;
          setMessages((prev) => prev.filter((m) => m.id !== messageId));
          return;
        }

        if (payload.type === 'chat:presence') {
          if (typeof payload.onlineCount === 'number') {
            setOnlineCount(payload.onlineCount);
          }
          return;
        }

        if (payload.type === 'chat:typing') {
          const alias = typeof payload.alias === 'string' ? payload.alias : '';
          const isTyping = Boolean(payload.isTyping);
          if (!alias) return;
          setTypingAliases((prev) => {
            if (isTyping) {
              return prev.includes(alias) ? prev : [...prev, alias];
            }
            return prev.filter((a) => a !== alias);
          });
          return;
        }

        if (payload.type === 'chat:error') {
          setError(
            typeof payload.message === 'string'
              ? payload.message
              : '채팅 처리 중 오류가 발생했습니다.'
          );
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (disposed) return;
        setConnectionState('reconnecting');
        const delay = Math.min(8000, 1000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimerRef.current = window.setTimeout(connectWebSocket, delay);
      };
    };

    connectWebSocket();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [user, onNoticeChange]);

  const emitTyping = (isTyping: boolean) => {
    if (user.backend === 'supabase') {
      const supabase = getSupabaseClient();
      const ch = supabase?.getChannels().find((c) => c.topic.includes('class-chat-room'));
      void ch?.send({
        type: 'broadcast',
        event: 'typing',
        payload: { alias: user.alias, isTyping, anonId: user.anonId },
      });
      return;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:typing', isTyping }));
    }
  };

  const handleInputChange = (value: string) => {
    setDraft(value);
    emitTyping(value.trim().length > 0);
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      emitTyping(false);
    }, 1800);
  };

  const sendMessage = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setError(null);

    const filterError = validateRespectfulText(trimmed);
    if (filterError) {
      setError(filterError);
      return;
    }

    if (user.backend === 'supabase') {
      try {
        await sendSupabaseChatMessage({
          user,
          content: trimmed,
          replyTo: replyTarget
            ? {
                id: replyTarget.id,
                author_name: replyTarget.author_name,
                content: replyTarget.content,
              }
            : null,
        });
        setDraft('');
        setReplyTarget(null);
        emitTyping(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : '메시지 전송에 실패했습니다.');
      }
      return;
    }

    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      setError('실시간 서버에 다시 연결하는 중입니다. 잠시 후 다시 시도해 주세요.');
      return;
    }

    wsRef.current.send(
      JSON.stringify({
        type: 'chat:send',
        content: trimmed,
        replyToId: replyTarget?.id ?? null,
      })
    );
    setDraft('');
    setReplyTarget(null);
    emitTyping(false);
    inputRef.current?.focus();
  };

  const handleToggleReaction = async (messageId: number, emoji: ChatReactionEmoji) => {
    setOpenPickerMsgId(null);
    if (user.backend === 'supabase') {
      try {
        await toggleSupabaseChatReaction(messageId, emoji);
      } catch (err) {
        setError(err instanceof Error ? err.message : '반응 등록에 실패했습니다.');
      }
      return;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'chat:reaction:toggle', messageId, emoji })
      );
    }
  };

  const handleDeleteMessage = async (messageId: number) => {
    setConfirmDeleteId(null);
    if (user.backend === 'supabase') {
      try {
        await deleteSupabaseChatMessage(messageId);
      } catch (err) {
        setError(err instanceof Error ? err.message : '메시지 삭제에 실패했습니다.');
      }
      return;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:delete', messageId }));
    }
  };

  const handleReportMessage = async (msg: ChatMessage, reason: ReportReason) => {
    setReportingMsgId(null);
    setError(null);
    try {
      await submitReport(user, 'chat', msg.id, reason, msg.content);
      setStatusMessage('신고가 담임 선생님에게 조용히 전달되었습니다.');
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : '신고 접수에 실패했습니다.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-148px)] min-h-[540px] max-w-4xl flex-col px-4 py-6 sm:px-6">
      <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900">
              우리반 실시간 톡
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {user.role === 'teacher'
                ? '담임 선생님으로 접속 중'
                : `익명 별명: ${user.alias}`}{' '}
              · 현재 접속 {onlineCount}명 ·{' '}
              {connectionState === 'connected'
                ? '실시간 연결됨'
                : connectionState === 'reconnecting'
                ? '다시 연결 중...'
                : '연결하는 중...'}
            </p>
          </div>

          <p className="text-xs text-slate-500">
            우리반 30명(남 13 · 여 17) 실시간 응원 채팅방
          </p>
        </div>

        {notice && (
          <div className="flex items-start gap-2.5 border-b border-orange-200 bg-orange-50/60 px-5 py-2.5 text-xs text-orange-950">
            <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-700" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="font-semibold mr-1.5">선생님 공지:</span>
              {notice.content}
            </p>
          </div>
        )}

        {statusMessage && (
          <div className="border-b border-orange-200 bg-orange-50 px-5 py-2 text-xs font-medium text-orange-900">
            {statusMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-semibold underline cursor-pointer"
            >
              닫기
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-slate-100/75 px-4 py-5 sm:px-6 space-y-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-semibold text-slate-800">
                아직 대화가 시작되지 않았어요
              </p>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
                우리반 친구들에게 오늘 기분이나 응원의 한마디를 보내보세요. 말풍선에 이모지 반응도 남길 수 있습니다.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const currentDateLabel = formatChatDateLabel(msg.created_at);
              const prevDateLabel = prevMsg ? formatChatDateLabel(prevMsg.created_at) : '';
              const showDateDivider = idx === 0 || currentDateLabel !== prevDateLabel;
              const canDelete = user.role === 'teacher' || msg.is_mine;

              return (
                <div key={msg.id} className="space-y-3">
                  {showDateDivider && (
                    <div className="flex items-center justify-center py-1">
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        {currentDateLabel}
                      </span>
                    </div>
                  )}

                  <div
                    className={`group flex flex-col ${
                      msg.is_mine ? 'items-end' : 'items-start'
                    }`}
                  >
                    {!msg.is_mine && (
                      <div className="mb-1 flex items-center gap-1.5 px-1 text-xs">
                        {msg.author_role === 'teacher' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-orange-800">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            담임 선생님
                          </span>
                        ) : (
                          <span className="font-medium text-slate-700">
                            {msg.author_name}
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={`flex max-w-[85%] sm:max-w-[75%] items-end gap-2 ${
                        msg.is_mine ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <div className="relative">
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                            msg.is_mine
                              ? 'rounded-tr-sm bg-orange-700 text-white'
                              : msg.author_role === 'teacher'
                              ? 'rounded-tl-sm border border-orange-200 bg-orange-50 text-slate-900'
                              : 'rounded-tl-sm border border-slate-200 bg-white text-slate-900'
                          }`}
                        >
                          {msg.reply_to && (
                            <div
                              className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                                msg.is_mine
                                  ? 'bg-orange-800/70 text-orange-50'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <p className="font-semibold">{msg.reply_to.author_name}에게 답장</p>
                              <p className="truncate opacity-90">{msg.reply_to.content}</p>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>

                        {openPickerMsgId === msg.id && (
                          <div
                            role="toolbar"
                            aria-label="반응 선택"
                            className={`absolute bottom-full mb-1.5 z-20 flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-md ${
                              msg.is_mine ? 'right-0' : 'left-0'
                            }`}
                          >
                            {ALLOWED_CHAT_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleToggleReaction(msg.id, emoji)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-slate-100 transition-transform hover:scale-110 cursor-pointer"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div
                        className={`flex flex-col gap-1 shrink-0 ${
                          msg.is_mine ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenPickerMsgId((curr) =>
                                curr === msg.id ? null : msg.id
                              )
                            }
                            aria-label="이모지 반응 남기기"
                            className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                          >
                            <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(msg);
                              inputRef.current?.focus();
                            }}
                            aria-label="이 메시지에 답장"
                            className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {!msg.is_mine && (
                            <button
                              type="button"
                              onClick={() =>
                                setReportingMsgId((curr) =>
                                  curr === msg.id ? null : msg.id
                                )
                              }
                              aria-label="메시지 신고"
                              className="rounded p-1 text-slate-400 hover:bg-white hover:text-amber-700 cursor-pointer"
                            >
                              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {canDelete &&
                            (confirmDeleteId === msg.id ? (
                              <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[11px] border border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-slate-500 cursor-pointer"
                                >
                                  취소
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                  className="font-semibold text-red-600 cursor-pointer"
                                >
                                  삭제
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(msg.id)}
                                aria-label="메시지 삭제"
                                className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            ))}
                        </div>

                        <time
                          dateTime={msg.created_at}
                          className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap"
                        >
                          {formatChatTime(msg.created_at)}
                        </time>
                      </div>
                    </div>

                    {reportingMsgId === msg.id && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px]">
                        <span className="font-medium text-amber-900">신고:</span>
                        {REPORT_REASONS.map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            onClick={() => void handleReportMessage(msg, reason)}
                            className="rounded border border-amber-300 bg-white px-2 py-0.5 text-amber-950 hover:bg-amber-100 cursor-pointer"
                          >
                            {reason}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setReportingMsgId(null)}
                          className="text-slate-500 px-1 cursor-pointer"
                        >
                          취소
                        </button>
                      </div>
                    )}

                    {msg.reactions.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
                        {msg.reactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => void handleToggleReaction(msg.id, r.emoji)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                              r.reacted
                                ? 'border-orange-700 bg-orange-50 text-orange-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span>{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listBottomRef} />
        </div>

        <div className="border-t border-slate-200 bg-white p-3 sm:p-4">
          {typingAliases.length > 0 && (
            <p className="mb-2 text-xs text-slate-500">
              {typingAliases.join(', ')}님이 입력 중...
            </p>
          )}

          {replyTarget && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CornerDownRight
                  className="h-3.5 w-3.5 shrink-0 text-orange-700"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800">
                    {replyTarget.author_name}에게 답장
                  </span>
                  <p className="truncate text-slate-500">{replyTarget.content}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="답장 취소"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <label htmlFor="class-chat-input" className="sr-only">
              실시간 채팅 입력
            </label>
            <textarea
              ref={inputRef}
              id="class-chat-input"
              rows={2}
              maxLength={500}
              value={draft}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="우리반 친구들에게 따뜻한 말을 보내보세요... (Enter 전송, Shift+Enter 줄바꿈)"
              className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
            />
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={!draft.trim()}
              className="inline-flex h-[62px] items-center justify-center gap-1.5 rounded-lg bg-orange-700 px-4 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              전송
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
