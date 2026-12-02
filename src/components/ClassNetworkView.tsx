import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  GitFork,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  addNetworkStudent,
  bulkCreateNetworkLinks,
  createDefaultClassRoster,
  createNetworkLink,
  deleteNetworkLink,
  deleteNetworkStudent,
  fetchAllMonthlyCounselForms,
  fetchClassNetwork,
  saveMonthlyCounselForm,
} from '../lib/apiClient';
import { validateRespectfulText } from '../lib/contentFilter';
import {
  autoDetectFormColumns,
  buildNetworkLinksFromFormRows,
  formatMonthLabel,
  getCurrentMonthKey,
  parseGoogleFormResponseTable,
  shiftMonthKey,
  validateAndNormalizeGoogleFormUrl,
  type FormColumnMapping,
} from '../lib/googleForms';
import {
  RELATION_TYPE_OPTIONS,
  type MonthlyCounselForm,
  type NetworkEdge,
  type NetworkStudentNode,
  type RelationType,
  type SessionUser,
  type StudentGender,
} from '../types/counsel';

interface ClassNetworkViewProps {
  user: SessionUser;
}

type LayoutMode = 'cluster' | 'circle' | 'gender';
type FilterRelation = 'all' | RelationType;
type GoogleFormTab = 'form-config' | 'csv-import';

interface GraphNode {
  label: string;
  gender: StudentGender | 'unknown';
  groupName: string;
  rosterId: number | null;
  inCount: number;
  outCount: number;
  totalDegree: number;
  cautionCount: number;
  mutualCount: number;
  x: number;
  y: number;
}

const SVG_WIDTH = 760;
const SVG_HEIGHT = 480;

// Image-inspired palette: Vermilion Orange (#EA580C), Cobalt Blue (#0284C7), Meadow Green (#3F8E22), Alert Red (#DC2626)
const RELATION_STYLE: Record<
  RelationType,
  { stroke: string; dash?: string; width: number; label: string; textClass: string }
> = {
  close: {
    stroke: '#EA580C',
    width: 2.5,
    label: '단짝·친밀',
    textClass: 'text-orange-700',
  },
  hangout: {
    stroke: '#0284C7',
    width: 1.9,
    label: '함께 어울림',
    textClass: 'text-sky-700',
  },
  wish: {
    stroke: '#3F8E22',
    dash: '5 4',
    width: 1.9,
    label: '가까워지고 싶음',
    textClass: 'text-lime-800',
  },
  caution: {
    stroke: '#DC2626',
    dash: '3 3',
    width: 2.2,
    label: '어색함·관심 필요',
    textClass: 'text-red-700',
  },
};

const RECOMMENDED_GOOGLE_FORM_QUESTIONS = `[구글 폼즈 월간 쪽지상담 추천 문항]
1. 내 번호·이름 (필수, 단답형) — 예: 14번 김하늘
2. 요즘 가장 마음이 잘 맞는 단짝 친구는? (단답형, 쉼표 구분)
3. 쉬는 시간이나 모둠 활동에 함께 어울리는 친구는? (단답형, 쉼표 구분)
4. 앞으로 더 친해지고 싶은 친구가 있다면? (선택, 단답형)
5. 요즘 어색하거나 관계 회복이 필요한 친구가 있나요? (선택, 단답형)
6. 담임 선생님께 전하고 싶은 말·고민 메모 (선택, 장문형)`;

function computeDeterministicPositions(
  nodes: Omit<GraphNode, 'x' | 'y'>[],
  edges: NetworkEdge[],
  mode: LayoutMode
): Record<string, { x: number; y: number }> {
  const result: Record<string, { x: number; y: number }> = {};
  const count = nodes.length;
  if (count === 0) return result;

  const cx = SVG_WIDTH / 2;
  const cy = SVG_HEIGHT / 2;

  if (mode === 'gender') {
    const males = nodes.filter((n) => n.gender === 'male');
    const females = nodes.filter((n) => n.gender === 'female');
    const others = nodes.filter((n) => n.gender === 'unknown');

    const placeGroup = (
      group: Omit<GraphNode, 'x' | 'y'>[],
      centerX: number,
      centerY: number,
      rx: number,
      ry: number
    ) => {
      group.forEach((n, idx) => {
        if (group.length === 1) {
          result[n.label] = { x: centerX, y: centerY };
          return;
        }
        const ring = idx % 2 === 0 ? 1 : 0.58;
        const angle = (2 * Math.PI * idx) / group.length - Math.PI / 2;
        result[n.label] = {
          x: centerX + Math.cos(angle) * rx * ring,
          y: centerY + Math.sin(angle) * ry * ring,
        };
      });
    };

    placeGroup(males, cx - 175, cy, 135, 165);
    placeGroup(females, cx + 175, cy, 135, 165);
    placeGroup(others, cx, cy + 165, 120, 45);
    return result;
  }

  const baseRadiusX = Math.min(285, 145 + count * 4.5);
  const baseRadiusY = Math.min(185, 105 + count * 3.2);
  nodes.forEach((n, idx) => {
    const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
    result[n.label] = {
      x: cx + Math.cos(angle) * baseRadiusX,
      y: cy + Math.sin(angle) * baseRadiusY,
    };
  });

  if (mode === 'circle') {
    return result;
  }

  const pos: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) {
    pos[n.label] = { ...result[n.label] };
  }

  const area = SVG_WIDTH * SVG_HEIGHT;
  const k = Math.sqrt(area / Math.max(count, 4)) * 0.72;
  const iterations = Math.min(70, 28 + count * 2);

  for (let iter = 0; iter < iterations; iter += 1) {
    const disp: Record<string, { dx: number; dy: number }> = {};
    for (const n of nodes) {
      disp[n.label] = { dx: 0, dy: 0 };
    }

    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const a = nodes[i].label;
        const b = nodes[j].label;
        const dx = pos[a].x - pos[b].x;
        const dy = pos[a].y - pos[b].y;
        const dist = Math.max(Math.hypot(dx, dy), 1);
        const force = (k * k) / dist;
        const ux = dx / dist;
        const uy = dy / dist;
        disp[a].dx += ux * force;
        disp[a].dy += uy * force;
        disp[b].dx -= ux * force;
        disp[b].dy -= uy * force;
      }
    }

    for (const edge of edges) {
      const p1 = pos[edge.source_student];
      const p2 = pos[edge.target_student];
      if (!p1 || !p2) continue;
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      const dist = Math.max(Math.hypot(dx, dy), 1);
      const weight =
        edge.relation_type === 'close' ? 1.35 : edge.relation_type === 'caution' ? 0.4 : 1.0;
      const force = ((dist * dist) / k) * 0.55 * weight;
      const ux = dx / dist;
      const uy = dy / dist;
      disp[edge.source_student].dx -= ux * force;
      disp[edge.source_student].dy -= uy * force;
      disp[edge.target_student].dx += ux * force;
      disp[edge.target_student].dy += uy * force;
    }

    const maxStep = Math.max(4, 26 * (1 - iter / iterations));
    for (const n of nodes) {
      const p = pos[n.label];
      const d = disp[n.label];
      d.dx += (cx - p.x) * 0.08;
      d.dy += (cy - p.y) * 0.08;
      const len = Math.hypot(d.dx, d.dy);
      if (len > 0) {
        const step = Math.min(len, maxStep);
        p.x = Math.max(44, Math.min(SVG_WIDTH - 44, p.x + (d.dx / len) * step));
        p.y = Math.max(40, Math.min(SVG_HEIGHT - 40, p.y + (d.dy / len) * step));
      }
    }
  }

  return pos;
}

export function ClassNetworkView({ user }: ClassNetworkViewProps) {
  // Strict teacher-only guard on relationship map
  if (user.role !== 'teacher') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <section className="rounded-xl border border-stone-200 bg-white p-8 text-center">
          <Lock className="mx-auto h-8 w-8 text-orange-700" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-bold text-stone-900">
            담임 선생님 전용 화면입니다
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            우리반 관계망 지도는 매월 구글 폼즈 쪽지상담을 바탕으로 담임 선생님만 열람하고 관리할 수 있습니다.
            학생 여러분은 상단 메뉴의 <strong>「월간 쪽지상담」</strong>에서 설문에 참여해 주세요.
          </p>
        </section>
      </div>
    );
  }

  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthKey());
  const [availableMonths, setAvailableMonths] = useState<string[]>(() => [getCurrentMonthKey()]);
  const [students, setStudents] = useState<NetworkStudentNode[]>([]);
  const [links, setLinks] = useState<NetworkEdge[]>([]);
  const [monthlyForms, setMonthlyForms] = useState<MonthlyCounselForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Google Forms workflow panel state
  const [showFormsPanel, setShowFormsPanel] = useState(true);
  const [formsTab, setFormsTab] = useState<GoogleFormTab>('form-config');
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Google Forms CSV / Sheets bulk importer state
  const [rawCsvText, setRawCsvText] = useState('');
  const [colMapping, setColMapping] = useState<FormColumnMapping>({
    sourceIdx: 0,
    closeIdx: -1,
    hangoutIdx: -1,
    wishIdx: -1,
    cautionIdx: -1,
    noteIdx: -1,
  });
  const [replaceMonth, setReplaceMonth] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  // Manual teacher observation link form
  const [sourceStudent, setSourceStudent] = useState('');
  const [targetStudent, setTargetStudent] = useState('');
  const [relationType, setRelationType] = useState<RelationType>('close');
  const [linkNote, setLinkNote] = useState('');
  const [submittingLink, setSubmittingLink] = useState(false);

  // Teacher roster state
  const [newStudentLabel, setNewStudentLabel] = useState('');
  const [newStudentGender, setNewStudentGender] = useState<StudentGender>('female');
  const [newStudentGroup, setNewStudentGroup] = useState('');
  const [addingStudent, setAddingStudent] = useState(false);
  const [creatingRoster, setCreatingRoster] = useState(false);

  // Graph UI controls
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('cluster');
  const [relationFilter, setRelationFilter] = useState<FilterRelation>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [manualPositions, setManualPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const dragLabelRef = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [networkRes, formsList] = await Promise.all([
        fetchClassNetwork(user, selectedMonth),
        fetchAllMonthlyCounselForms(user).catch(() => [] as MonthlyCounselForm[]),
      ]);
      setStudents(networkRes.students);
      setLinks(networkRes.links);
      setAvailableMonths(networkRes.availableMonths);
      setMonthlyForms(formsList);

      const matchedForm = formsList.find((f) => f.month_key === selectedMonth);
      setFormTitle(
        matchedForm?.title || `${formatMonthLabel(selectedMonth)} 월간 쪽지상담`
      );
      setFormUrl(matchedForm?.form_url || '');
      setFormDescription(matchedForm?.description || '');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '관계망 데이터를 불러오지 못했습니다. Supabase SQL 스크립트가 최신 버전인지 확인해 주세요.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, selectedMonth]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Reset node selection & manual drags when changing month
  useEffect(() => {
    setSelectedLabel(null);
    setManualPositions({});
  }, [selectedMonth]);

  // Parsed table from CSV / pasted Google Sheets
  const parsedTable = useMemo(() => parseGoogleFormResponseTable(rawCsvText), [rawCsvText]);

  useEffect(() => {
    if (parsedTable.headers.length > 0) {
      setColMapping(autoDetectFormColumns(parsedTable.headers));
    }
  }, [parsedTable.headers]);

  const parsedCandidates = useMemo(() => {
    if (parsedTable.rows.length === 0) return [];
    return buildNetworkLinksFromFormRows(parsedTable.rows, colMapping);
  }, [parsedTable.rows, colMapping]);

  const activeFormValidation = useMemo(() => {
    if (!formUrl.trim()) return null;
    return validateAndNormalizeGoogleFormUrl(formUrl);
  }, [formUrl]);

  const handleSaveMonthlyForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNoticeMsg(null);
    setSavingForm(true);
    try {
      const saved = await saveMonthlyCounselForm(user, {
        month_key: selectedMonth,
        title: formTitle,
        form_url: formUrl,
        description: formDescription,
      });
      setMonthlyForms((prev) => {
        const rest = prev.filter((f) => f.month_key !== selectedMonth);
        return saved ? [saved, ...rest] : rest;
      });
      setNoticeMsg(
        saved
          ? `${formatMonthLabel(selectedMonth)} 구글 폼즈 쪽지상담 링크가 저장되었습니다.`
          : `${formatMonthLabel(selectedMonth)} 구글 폼즈 링크가 내려졌습니다.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '구글 폼즈 링크 저장에 실패했습니다.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleClearMonthlyForm = async () => {
    setError(null);
    setNoticeMsg(null);
    setSavingForm(true);
    try {
      await saveMonthlyCounselForm(user, {
        month_key: selectedMonth,
        title: '',
        form_url: '',
        description: '',
      });
      setFormUrl('');
      setFormDescription('');
      setMonthlyForms((prev) => prev.filter((f) => f.month_key !== selectedMonth));
      setNoticeMsg(`${formatMonthLabel(selectedMonth)} 구글 폼즈 링크를 비웠습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '링크 해제에 실패했습니다.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      setRawCsvText(text);
    } catch {
      setError('CSV 파일을 읽지 못했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportCsvLinks = async () => {
    if (parsedCandidates.length === 0) return;
    setError(null);
    setNoticeMsg(null);
    setImportingCsv(true);
    try {
      const res = await bulkCreateNetworkLinks(user, {
        month_key: selectedMonth,
        replaceMonth,
        items: parsedCandidates,
      });
      setRawCsvText('');
      await loadData();
      setNoticeMsg(
        `${formatMonthLabel(selectedMonth)} 관계망 지도에 쪽지상담 응답 ${res.added}건을 반영했습니다.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '응답 가져오기에 실패했습니다.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleCopyPromptGuide = async () => {
    try {
      await navigator.clipboard.writeText(RECOMMENDED_GOOGLE_FORM_QUESTIONS);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const allKnownStudentLabels = useMemo(() => {
    const set = new Set<string>(students.map((s) => s.label));
    for (const l of links) {
      set.add(l.source_student);
      set.add(l.target_student);
    }
    return Array.from(set);
  }, [students, links]);

  const filteredLinks = useMemo(() => {
    if (relationFilter === 'all') return links;
    return links.filter((l) => l.relation_type === relationFilter);
  }, [links, relationFilter]);

  const mutualPairs = useMemo(() => {
    const directedPositive = new Set<string>();
    for (const l of links) {
      if (l.relation_type !== 'caution') {
        directedPositive.add(`${l.source_student}|||${l.target_student}`);
      }
    }
    const pairs = new Set<string>();
    for (const key of directedPositive) {
      const [a, b] = key.split('|||');
      if (directedPositive.has(`${b}|||${a}`)) {
        const sorted = [a, b].sort().join('|||');
        pairs.add(sorted);
      }
    }
    return pairs;
  }, [links]);

  const graphNodes: GraphNode[] = useMemo(() => {
    const rosterByLabel = new Map<string, NetworkStudentNode>();
    for (const s of students) rosterByLabel.set(s.label, s);

    const baseList: Omit<GraphNode, 'x' | 'y'>[] = allKnownStudentLabels.map((label) => {
      const roster = rosterByLabel.get(label);
      const inLinks = links.filter((l) => l.target_student === label);
      const outLinks = links.filter((l) => l.source_student === label);
      const cautionCount = links.filter(
        (l) =>
          l.relation_type === 'caution' &&
          (l.source_student === label || l.target_student === label)
      ).length;
      let mutualCount = 0;
      for (const pair of mutualPairs) {
        const [a, b] = pair.split('|||');
        if (a === label || b === label) mutualCount += 1;
      }

      return {
        label,
        gender: roster ? roster.gender : 'unknown',
        groupName: roster?.group_name || '',
        rosterId: roster?.id ?? null,
        inCount: inLinks.length,
        outCount: outLinks.length,
        totalDegree: inLinks.length + outLinks.length,
        cautionCount,
        mutualCount,
      };
    });

    const computed = computeDeterministicPositions(baseList, filteredLinks, layoutMode);
    return baseList.map((node) => {
      const pos = manualPositions[node.label] || computed[node.label] || { x: 380, y: 240 };
      return {
        ...node,
        x: pos.x,
        y: pos.y,
      };
    });
  }, [
    students,
    allKnownStudentLabels,
    links,
    filteredLinks,
    mutualPairs,
    layoutMode,
    manualPositions,
  ]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const n of graphNodes) map.set(n.label, n);
    return map;
  }, [graphNodes]);

  const insights = useMemo(() => {
    const isolated = graphNodes.filter((n) => n.totalDegree <= 1);
    const hubs = graphNodes
      .filter((n) => n.inCount >= 2)
      .slice()
      .sort((a, b) => b.inCount - a.inCount)
      .slice(0, 6);
    const cautionEdges = links.filter((l) => l.relation_type === 'caution');
    return {
      isolated,
      hubs,
      cautionEdges,
    };
  }, [graphNodes, links]);

  const selectedNode = selectedLabel ? nodeMap.get(selectedLabel) || null : null;

  const selectedNodeDetails = useMemo(() => {
    if (!selectedLabel) return null;
    const outgoing = links.filter((l) => l.source_student === selectedLabel);
    const incoming = links.filter((l) => l.target_student === selectedLabel);
    const mutualPeers: string[] = [];
    for (const pair of mutualPairs) {
      const [a, b] = pair.split('|||');
      if (a === selectedLabel) mutualPeers.push(b);
      else if (b === selectedLabel) mutualPeers.push(a);
    }
    return { outgoing, incoming, mutualPeers };
  }, [selectedLabel, links, mutualPairs]);

  const handleSubmitLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNoticeMsg(null);

    if (!sourceStudent.trim() || !targetStudent.trim()) {
      setError('학생 이름(또는 반 번호)을 모두 입력해 주세요.');
      return;
    }
    if (sourceStudent.trim() === targetStudent.trim()) {
      setError('출발 학생과 대상 학생 칸에는 서로 다른 이름을 입력해 주세요.');
      return;
    }
    if (linkNote.trim()) {
      const filterErr = validateRespectfulText(linkNote);
      if (filterErr) {
        setError(filterErr);
        return;
      }
    }

    setSubmittingLink(true);
    try {
      const created = await createNetworkLink(user, {
        month_key: selectedMonth,
        source_student: sourceStudent,
        target_student: targetStudent,
        relation_type: relationType,
        note: linkNote,
      });
      setLinks((prev) => [created, ...prev]);
      setTargetStudent('');
      setLinkNote('');
      setNoticeMsg(`${formatMonthLabel(selectedMonth)} 관계망 지도에 관찰 관계가 반영되었습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '관계 등록에 실패했습니다.');
    } finally {
      setSubmittingLink(false);
    }
  };

  const handleDeleteLink = async (id: number) => {
    setError(null);
    try {
      await deleteNetworkLink(user, id);
      setLinks((prev) => prev.filter((l) => l.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : '삭제에 실패했습니다.');
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentLabel.trim()) return;
    setError(null);
    setNoticeMsg(null);
    setAddingStudent(true);
    try {
      const created = await addNetworkStudent(user, {
        label: newStudentLabel,
        gender: newStudentGender,
        group_name: newStudentGroup,
      });
      setStudents((prev) => [...prev, created]);
      setNewStudentLabel('');
      setNewStudentGroup('');
      setNoticeMsg(`${created.label} 학생이 명단에 추가되었습니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '학생 추가에 실패했습니다.');
    } finally {
      setAddingStudent(false);
    }
  };

  const handleCreateDefaultRoster = async () => {
    setError(null);
    setNoticeMsg(null);
    setCreatingRoster(true);
    try {
      await createDefaultClassRoster(user);
      await loadData();
      setNoticeMsg('우리반 30명(1~30번 · 남 13 · 여 17) 기본 명단을 준비했습니다.');
    } catch (err) {
      setError(err instanceof Error ? err.message : '명단 생성에 실패했습니다.');
    } finally {
      setCreatingRoster(false);
    }
  };

  const handleDeleteStudent = async (id: number, label: string) => {
    setError(null);
    try {
      await deleteNetworkStudent(user, id);
      setStudents((prev) => prev.filter((s) => s.id !== id));
      if (selectedLabel === label) setSelectedLabel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '학생 삭제에 실패했습니다.');
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragLabelRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = SVG_WIDTH / rect.width;
    const scaleY = SVG_HEIGHT / rect.height;
    const x = Math.max(40, Math.min(SVG_WIDTH - 40, (e.clientX - rect.left) * scaleX));
    const y = Math.max(36, Math.min(SVG_HEIGHT - 36, (e.clientY - rect.top) * scaleY));
    const label = dragLabelRef.current;
    setManualPositions((prev) => ({
      ...prev,
      [label]: { x, y },
    }));
  };

  const handleSvgPointerUp = () => {
    dragLabelRef.current = null;
  };

  const resetManualLayout = (nextMode: LayoutMode) => {
    setManualPositions({});
    setLayoutMode(nextMode);
  };

  const savedFormForMonth = monthlyForms.find((f) => f.month_key === selectedMonth);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header, Month Switcher & Summary Strip */}
      <section className="rounded-xl border border-stone-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold text-orange-700">
              담임 선생님 전용 · 매월 구글 폼즈 쪽지상담 기반 교우 관계망 분석
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-stone-900">
              {formatMonthLabel(selectedMonth)} 우리반 관계망 지도
            </h1>
            <p className="mt-1.5 text-sm text-stone-600">
              학생들은 <strong>월간 쪽지상담(Google Forms)</strong>으로 응답하고, 관계망 지도는 담임 선생님만 월별로 확인·관리합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 p-1">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                aria-label="이전 달"
                className="rounded p-1.5 text-stone-600 hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <label className="relative inline-flex items-center">
                <span className="sr-only">조회 월 선택</span>
                <Calendar
                  className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-orange-700"
                  aria-hidden="true"
                />
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonth(e.target.value);
                  }}
                  className="bg-transparent py-1 pl-7 pr-2 text-xs font-semibold text-stone-900 focus:outline-none tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                aria-label="다음 달"
                className="rounded p-1.5 text-stone-600 hover:bg-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFormsPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showFormsPanel
                  ? 'border-orange-700 bg-orange-50 text-orange-900'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
              구글 폼즈 연동
            </button>

            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              새로고침
            </button>
          </div>
        </div>

        {availableMonths.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-stone-500 mr-1">월별 빠른 이동:</span>
            {availableMonths.map((mk) => (
              <button
                key={mk}
                type="button"
                onClick={() => setSelectedMonth(mk)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors tabular-nums cursor-pointer ${
                  mk === selectedMonth
                    ? 'bg-orange-700 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {formatMonthLabel(mk)}
              </button>
            ))}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-stone-100 pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-stone-500">지도 내 학생 수</p>
            <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums">
              {graphNodes.length}명
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">{formatMonthLabel(selectedMonth)} 관계선</p>
            <p className="mt-1 font-mono text-2xl font-bold text-orange-700 tabular-nums">
              {links.length}건
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">상호 지목(쌍방)</p>
            <p className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
              {mutualPairs.size}쌍
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500">살펴볼 신호</p>
            <p className="mt-1 font-mono text-lg font-bold text-amber-700 tabular-nums">
              고립 {insights.isolated.length} · 주의 {insights.cautionEdges.length}
            </p>
          </div>
        </div>
      </section>

      {(error || noticeMsg) && (
        <div>
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}
          {noticeMsg && (
            <p className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-950">
              {noticeMsg}
            </p>
          )}
        </div>
      )}

      {/* Monthly Google Forms Integration Panel */}
      {showFormsPanel && (
        <section className="rounded-xl border border-orange-200 bg-white p-6 space-y-5">
          <div className="flex flex-col gap-3 border-b border-stone-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900">
                {formatMonthLabel(selectedMonth)} 구글 폼즈 쪽지상담 연동
              </h2>
              <p className="mt-0.5 text-xs text-stone-600">
                ① 학생들에게 보낼 월간 구글 폼즈 링크를 등록하거나 ② 설문 응답 CSV·시트 표를 불러와 관계망 지도를 한 번에 그릴 수 있습니다.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="구글 폼즈 연동 메뉴"
              className="flex items-center gap-1 rounded-lg bg-stone-100 p-1 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={formsTab === 'form-config'}
                onClick={() => setFormsTab('form-config')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  formsTab === 'form-config'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Link2 className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                이달의 폼 링크 설정
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={formsTab === 'csv-import'}
                onClick={() => setFormsTab('csv-import')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  formsTab === 'csv-import'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Upload className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                응답 CSV·시트 가져오기
              </button>
            </div>
          </div>

          {formsTab === 'form-config' ? (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleSaveMonthlyForm} className="lg:col-span-7 space-y-4">
                <div>
                  <label
                    htmlFor="monthly-form-title"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    쪽지상담 설문 제목
                  </label>
                  <input
                    id="monthly-form-title"
                    type="text"
                    maxLength={80}
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder={`${formatMonthLabel(selectedMonth)} 우리반 쪽지상담`}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="monthly-form-url"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    구글 폼즈 설문 링크 (Google Forms URL)
                  </label>
                  <input
                    id="monthly-form-url"
                    type="url"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://docs.google.com/forms/d/e/.../viewform 또는 https://forms.gle/..."
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                  {activeFormValidation && !activeFormValidation.valid && (
                    <p className="mt-1 text-xs text-red-700">{activeFormValidation.error}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="monthly-form-desc"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    학생들에게 보여줄 안내 문구 (선택)
                  </label>
                  <textarea
                    id="monthly-form-desc"
                    rows={2}
                    maxLength={300}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="예: 5분 정도 걸려요. 솔직한 마음을 적어주면 선생님만 읽고 도와줄게요."
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white p-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    {savedFormForMonth && (
                      <a
                        href={savedFormForMonth.form_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        등록된 폼 열기
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {savedFormForMonth && (
                      <button
                        type="button"
                        disabled={savingForm}
                        onClick={() => void handleClearMonthlyForm()}
                        className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                      >
                        링크 내리기
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingForm}
                      className="rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {savingForm ? '저장 중...' : `${formatMonthLabel(selectedMonth)} 링크 저장`}
                    </button>
                  </div>
                </div>
              </form>

              <div className="lg:col-span-5 rounded-xl border border-stone-200 bg-stone-50/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-stone-900">
                    자동 인식이 잘 되는 구글 폼즈 추천 문항
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleCopyPromptGuide()}
                    className="inline-flex items-center gap-1 rounded border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedPrompt ? '복사됨' : '문항 복사'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg border border-stone-200 bg-white p-3 text-[11px] leading-relaxed text-stone-700 font-sans">
                  {RECOMMENDED_GOOGLE_FORM_QUESTIONS}
                </pre>
                <p className="text-[11px] leading-relaxed text-stone-500">
                  팁: Google Forms 응답 탭에서 <strong>「Sheets로 보기」</strong> 후 복사해 붙여넣거나,{' '}
                  <strong>「응답 다운로드(.csv)」</strong> 파일을 올리면 열이 자동으로 연결됩니다.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-stone-600">
                  구글 폼즈에서 내려받은 <strong>.csv 파일</strong>을 선택하거나, 구글 스프레드시트 응답 표를 통째로 복사(Ctrl+C)해 아래 칸에 붙여넣어 주세요.
                </p>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-900 hover:bg-orange-100 whitespace-nowrap shrink-0 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                  CSV 파일 불러오기
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => void handleCsvFileUpload(e)}
                    className="sr-only"
                  />
                </label>
              </div>

              <textarea
                rows={4}
                value={rawCsvText}
                onChange={(e) => setRawCsvText(e.target.value)}
                placeholder="타임스탬프,내 번호·이름,단짝 친구,함께 어울리는 친구,친해지고 싶은 친구,어색한 친구,선생님께 전할 말&#10;2026-03-02,1번 김민수,2번 박지훈,3번 이서준,,15번 최유나,모둠 활동 잘 맞아요"
                className="w-full rounded-lg border border-stone-300 bg-stone-50 p-3 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-600 focus:bg-white focus:outline-none"
              />

              {parsedTable.headers.length > 0 && (
                <div className="space-y-4 rounded-xl border border-stone-200 bg-stone-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-stone-900 tabular-nums">
                      감지된 응답 {parsedTable.rows.length}행 · 열(컬럼) 연결 확인
                    </p>
                    <span className="text-xs font-semibold text-orange-700 tabular-nums">
                      생성 예정 관계선 {parsedCandidates.length}건
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {(
                      [
                        { key: 'sourceIdx' as const, label: '응답자(본인) 열 *' },
                        { key: 'closeIdx' as const, label: '단짝·친밀 친구 열' },
                        { key: 'hangoutIdx' as const, label: '함께 어울리는 친구 열' },
                        { key: 'wishIdx' as const, label: '가까워지고 싶은 친구 열' },
                        { key: 'cautionIdx' as const, label: '어색함·관심 필요 열' },
                        { key: 'noteIdx' as const, label: '선생님 메모 열' },
                      ]
                    ).map((field) => (
                      <div key={field.key}>
                        <label className="block text-[11px] font-semibold text-stone-700">
                          {field.label}
                        </label>
                        <select
                          value={colMapping[field.key]}
                          onChange={(e) =>
                            setColMapping((prev) => ({
                              ...prev,
                              [field.key]: Number(e.target.value),
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-orange-600 focus:outline-none"
                        >
                          {field.key !== 'sourceIdx' && <option value={-1}>사용 안 함</option>}
                          {parsedTable.headers.map((h, idx) => (
                            <option key={idx} value={idx}>
                              [{idx + 1}열] {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {parsedCandidates.length > 0 && (
                    <div className="max-h-36 overflow-y-auto rounded-lg border border-stone-200 bg-white p-3 text-xs space-y-1">
                      {parsedCandidates.slice(0, 10).map((item, idx) => (
                        <div key={idx} className="flex flex-wrap items-center gap-2 text-stone-700">
                          <span className="font-semibold text-stone-900">
                            {item.source_student}
                          </span>
                          <span className="text-stone-400">→</span>
                          <span className="font-semibold text-stone-900">
                            {item.target_student}
                          </span>
                          <span className={RELATION_STYLE[item.relation_type].textClass}>
                            ({RELATION_STYLE[item.relation_type].label})
                          </span>
                          {item.note && <span className="text-stone-500">· {item.note}</span>}
                        </div>
                      ))}
                      {parsedCandidates.length > 10 && (
                        <p className="pt-1 text-[11px] text-stone-500">
                          외 {parsedCandidates.length - 10}건 더 있습니다.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replaceMonth}
                        onChange={(e) => setReplaceMonth(e.target.checked)}
                        className="h-4 w-4 rounded border-stone-300 accent-orange-700"
                      />
                      {formatMonthLabel(selectedMonth)} 기존 관계선을 비우고 새로 덮어쓰기
                    </label>

                    <button
                      type="button"
                      disabled={importingCsv || parsedCandidates.length === 0}
                      onClick={() => void handleImportCsvLinks()}
                      className="rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {importingCsv
                        ? '지도에 반영 중...'
                        : `${formatMonthLabel(selectedMonth)} 지도에 ${parsedCandidates.length}건 반영`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Main Interactive Map + Inspector Split */}
      <div className="grid gap-6 lg:grid-cols-12 items-stretch">
        <section className="lg:col-span-8 flex flex-col rounded-xl border border-stone-200 bg-white p-5">
          <div className="flex flex-col gap-3 border-b border-stone-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="관계망 배치 방식"
              className="flex items-center gap-1 rounded-lg bg-stone-100 p-1 overflow-x-auto"
            >
              {[
                { id: 'cluster' as LayoutMode, label: '클러스터 배치' },
                { id: 'circle' as LayoutMode, label: '원형 배치' },
                { id: 'gender' as LayoutMode, label: '남·여 분리' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={layoutMode === m.id}
                  onClick={() => resetManualLayout(m.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    layoutMode === m.id
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-48">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="학생 검색..."
                aria-label="관계망에서 학생 검색"
                className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setRelationFilter('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  relationFilter === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:text-stone-900'
                }`}
              >
                전체 관계
              </button>
              {RELATION_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setRelationFilter(opt.code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    relationFilter === opt.code
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-stone-500">
              노드를 드래그해 이동 · 클릭해 상세 보기
            </span>
          </div>

          <div className="mt-4 flex-1 min-h-[380px] overflow-hidden rounded-lg border border-stone-200 bg-stone-50/70">
            {loading ? (
              <div className="flex h-[420px] items-center justify-center text-xs text-stone-500">
                관계망 지도를 불러오는 중입니다...
              </div>
            ) : graphNodes.length === 0 ? (
              <div className="flex h-[420px] flex-col items-center justify-center px-6 text-center">
                <GitFork className="h-8 w-8 text-orange-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-stone-800">
                  {formatMonthLabel(selectedMonth)} 관계망에 등록된 학생이나 연결이 없습니다
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-stone-500">
                  아래에서 <strong>「우리반 30명 기본 명단 만들기」</strong>를 누르거나, 상단 구글 폼즈 응답 CSV를 불러오면 관계망 지도가 그려집니다.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCreateDefaultRoster()}
                  disabled={creatingRoster}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {creatingRoster ? '생성 중...' : '우리반 30명(남 13·여 17) 기본 명단 만들기'}
                </button>
              </div>
            ) : (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                className="h-full w-full select-none touch-none"
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSelectedLabel(null);
                }}
              >
                <defs>
                  <pattern id="grid-dot" width="32" height="32" patternUnits="userSpaceOnUse">
                    <circle cx="1" cy="1" r="1" fill="#D6D3D1" opacity="0.7" />
                  </pattern>
                  <marker
                    id="arrow-close"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#EA580C" />
                  </marker>
                  <marker
                    id="arrow-hangout"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0284C7" />
                  </marker>
                  <marker
                    id="arrow-wish"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#3F8E22" />
                  </marker>
                  <marker
                    id="arrow-caution"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#DC2626" />
                  </marker>
                </defs>

                <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="url(#grid-dot)" />

                {layoutMode === 'gender' && (
                  <g>
                    <line
                      x1={SVG_WIDTH / 2}
                      y1={20}
                      x2={SVG_WIDTH / 2}
                      y2={SVG_HEIGHT - 20}
                      stroke="#D6D3D1"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={SVG_WIDTH / 4}
                      y={24}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#0369A1"
                    >
                      남학생 그룹
                    </text>
                    <text
                      x={(SVG_WIDTH * 3) / 4}
                      y={24}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#C2410C"
                    >
                      여학생 그룹
                    </text>
                  </g>
                )}

                {/* Edges */}
                <g>
                  {filteredLinks.map((edge) => {
                    const from = nodeMap.get(edge.source_student);
                    const to = nodeMap.get(edge.target_student);
                    if (!from || !to) return null;

                    const dx = to.x - from.x;
                    const dy = to.y - from.y;
                    const dist = Math.max(Math.hypot(dx, dy), 1);
                    const targetRadius = Math.min(22, 13 + to.inCount * 1.5) + 4;
                    const sourceRadius = Math.min(22, 13 + from.inCount * 1.5) + 2;

                    const x1 = from.x + (dx / dist) * sourceRadius;
                    const y1 = from.y + (dy / dist) * sourceRadius;
                    const x2 = to.x - (dx / dist) * targetRadius;
                    const y2 = to.y - (dy / dist) * targetRadius;

                    const mx = (x1 + x2) / 2 - (dy / dist) * 14;
                    const my = (y1 + y2) / 2 + (dx / dist) * 14;

                    const sortedPair = [edge.source_student, edge.target_student]
                      .sort()
                      .join('|||');
                    const isMutual =
                      edge.relation_type !== 'caution' && mutualPairs.has(sortedPair);
                    const style = RELATION_STYLE[edge.relation_type];

                    const isHighlighted =
                      !selectedLabel ||
                      edge.source_student === selectedLabel ||
                      edge.target_student === selectedLabel;

                    return (
                      <path
                        key={edge.id}
                        d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                        fill="none"
                        stroke={style.stroke}
                        strokeWidth={isMutual ? style.width + 0.8 : style.width}
                        strokeDasharray={style.dash}
                        opacity={isHighlighted ? 0.88 : 0.14}
                        markerEnd={`url(#arrow-${edge.relation_type})`}
                      />
                    );
                  })}
                </g>

                {/* Nodes */}
                <g>
                  {graphNodes.map((node) => {
                    const radius = Math.min(22, 13 + node.inCount * 1.5);
                    const isSelected = selectedLabel === node.label;
                    const matchesSearch =
                      searchQuery.trim().length > 0 &&
                      node.label.toLowerCase().includes(searchQuery.trim().toLowerCase());

                    const isConnectedToSelected =
                      !selectedLabel ||
                      isSelected ||
                      filteredLinks.some(
                        (l) =>
                          (l.source_student === selectedLabel && l.target_student === node.label) ||
                          (l.target_student === selectedLabel && l.source_student === node.label)
                      );

                    const fill =
                      node.gender === 'male'
                        ? '#E0F2FE'
                        : node.gender === 'female'
                        ? '#FFEDD5'
                        : '#F5F5F4';
                    const stroke =
                      node.cautionCount > 0
                        ? '#DC2626'
                        : isSelected || matchesSearch
                        ? '#C2410C'
                        : node.gender === 'male'
                        ? '#0284C7'
                        : node.gender === 'female'
                        ? '#EA580C'
                        : '#57534E';

                    return (
                      <g
                        key={node.label}
                        transform={`translate(${node.x}, ${node.y})`}
                        opacity={isConnectedToSelected ? 1 : 0.25}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragLabelRef.current = node.label;
                          setSelectedLabel(node.label);
                        }}
                      >
                        {(isSelected || matchesSearch) && (
                          <circle
                            r={radius + 5}
                            fill="none"
                            stroke="#EA580C"
                            strokeWidth={2.2}
                          />
                        )}
                        <circle
                          r={radius}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={isSelected ? 2.5 : 1.75}
                        />
                        <text
                          textAnchor="middle"
                          dy="0.32em"
                          fontSize="9.5"
                          fontWeight="700"
                          fill="#1C1917"
                        >
                          {node.inCount > 0
                            ? `+${node.inCount}`
                            : node.gender === 'male'
                            ? '남'
                            : node.gender === 'female'
                            ? '여'
                            : '·'}
                        </text>
                        <text
                          y={radius + 12}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight={isSelected ? '700' : '600'}
                          fill="#1C1917"
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-[#EA580C]" aria-hidden="true" />
              단짝·친밀 (주황 실선)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-[#0284C7]" aria-hidden="true" />
              함께 어울림 (파랑)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#3F8E22]"
                aria-hidden="true"
              />
              가까워지고 싶음 (초록)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#DC2626]"
                aria-hidden="true"
              />
              어색함·관심 필요 (빨강)
            </span>
            <span className="text-stone-400">|</span>
            <span>원 크기·숫자(+N): 친구에게 지목받은 횟수</span>
          </div>
        </section>

        <aside className="lg:col-span-4 flex flex-col gap-6">
          <section className="rounded-xl border border-stone-200 bg-white p-5">
            <h2 className="font-display text-base font-bold text-stone-900">
              {selectedNode ? `${selectedNode.label} 관계 상세` : '학생을 선택해 살펴보세요'}
            </h2>

            {selectedNode && selectedNodeDetails ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                  <span>
                    {selectedNode.gender === 'male'
                      ? '남학생'
                      : selectedNode.gender === 'female'
                      ? '여학생'
                      : '명단 미등록'}
                  </span>
                  {selectedNode.groupName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedNode.groupName}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">들어온 지목 {selectedNode.inCount}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">나간 연결 {selectedNode.outCount}</span>
                </div>

                {selectedNodeDetails.mutualPeers.length > 0 && (
                  <div className="rounded-lg bg-orange-50/80 px-3.5 py-2.5 text-xs text-orange-950">
                    <span className="font-semibold">상호 연결 친구: </span>
                    {selectedNodeDetails.mutualPeers.join(', ')}
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-stone-700">
                    이 학생이 연결한 친구 ({selectedNodeDetails.outgoing.length})
                  </p>
                  {selectedNodeDetails.outgoing.length === 0 ? (
                    <p className="mt-1 text-xs text-stone-400">제출·기록된 연결이 없습니다.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5 text-xs">
                      {selectedNodeDetails.outgoing.map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-2">
                          <span>
                            → <strong>{e.target_student}</strong>{' '}
                            <span className={RELATION_STYLE[e.relation_type].textClass}>
                              ({RELATION_STYLE[e.relation_type].label})
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLink(e.id)}
                            className="text-stone-400 hover:text-red-700 cursor-pointer"
                            aria-label="연결 삭제"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold text-stone-700">
                    이 학생을 지목한 친구 ({selectedNodeDetails.incoming.length})
                  </p>
                  {selectedNodeDetails.incoming.length === 0 ? (
                    <p className="mt-1 text-xs text-stone-400">아직 지목한 친구 기록이 없습니다.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5 text-xs">
                      {selectedNodeDetails.incoming.map((e) => (
                        <li key={e.id}>
                          <strong>{e.source_student}</strong> → 나{' '}
                          <span className={RELATION_STYLE[e.relation_type].textClass}>
                            ({RELATION_STYLE[e.relation_type].label})
                          </span>
                          {e.note && <span className="block text-stone-500">“{e.note}”</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSourceStudent(selectedNode.label)}
                  className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100 cursor-pointer"
                >
                  이 학생을 출발점으로 관찰 관계 추가하기
                </button>
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-stone-500">
                왼쪽 지도에서 학생 원을 클릭하면 상호 친구, 지목 현황, 교우 갈등 신호를 자세히 확인할 수 있습니다.
              </p>
            )}
          </section>

          <section className="flex-1 rounded-xl border border-stone-200 bg-white p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-stone-900">
              {formatMonthLabel(selectedMonth)} 살펴보기 신호
            </h2>

            <div>
              <p className="text-xs font-semibold text-amber-800">
                연결이 적은 학생 (0~1건 · {insights.isolated.length}명)
              </p>
              {insights.isolated.length === 0 ? (
                <p className="mt-1 text-xs text-stone-400">해당 학생이 없습니다.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {insights.isolated.slice(0, 12).map((n) => (
                    <button
                      key={n.label}
                      type="button"
                      onClick={() => setSelectedLabel(n.label)}
                      className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100 cursor-pointer"
                    >
                      {n.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-stone-100 pt-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-red-700">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                어색함·관심 필요 ({insights.cautionEdges.length}건)
              </p>
              {insights.cautionEdges.length === 0 ? (
                <p className="mt-1 text-xs text-stone-400">아직 등록된 갈등·어색 신호가 없습니다.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs text-stone-700">
                  {insights.cautionEdges.slice(0, 5).map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedLabel(e.source_student)}
                        className="font-semibold hover:underline cursor-pointer"
                      >
                        {e.source_student}
                      </button>{' '}
                      ↔{' '}
                      <button
                        type="button"
                        onClick={() => setSelectedLabel(e.target_student)}
                        className="font-semibold hover:underline cursor-pointer"
                      >
                        {e.target_student}
                      </button>
                      {e.note && <span className="text-stone-500"> · {e.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-stone-100 pt-3">
              <p className="text-xs font-semibold text-orange-800">
                또래 중심 학생 (지목 2건 이상)
              </p>
              {insights.hubs.length === 0 ? (
                <p className="mt-1 text-xs text-stone-400">연결이 쌓이면 자동으로 표시됩니다.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {insights.hubs.map((n) => (
                    <button
                      key={n.label}
                      type="button"
                      onClick={() => setSelectedLabel(n.label)}
                      className="rounded border border-orange-200 bg-orange-50 px-2 py-1 text-xs font-medium text-orange-950 hover:bg-orange-100 tabular-nums cursor-pointer"
                    >
                      {n.label} ({n.inCount})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* Bottom Row: Teacher Manual Link Form & 30-Student Roster Management */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-xl border border-stone-200 bg-white p-6">
          <h2 className="font-display text-lg font-bold text-stone-900">
            {formatMonthLabel(selectedMonth)} 담임 관찰 관계 직접 추가
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            교실 관찰이나 개별 면담을 통해 파악한 학생 간 관계를 이달의 지도에 직접 추가할 수 있습니다.
          </p>

          <datalist id="teacher-roster-options">
            {allKnownStudentLabels.map((label) => (
              <option key={label} value={label} />
            ))}
          </datalist>

          <form onSubmit={handleSubmitLink} className="mt-4 space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="teacher-source-student"
                  className="block text-xs font-medium text-stone-700"
                >
                  학생 A (출발)
                </label>
                <input
                  id="teacher-source-student"
                  list="teacher-roster-options"
                  type="text"
                  required
                  maxLength={24}
                  value={sourceStudent}
                  onChange={(e) => setSourceStudent(e.target.value)}
                  placeholder="예: 1번 학생"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-target-student"
                  className="block text-xs font-medium text-stone-700"
                >
                  학생 B (대상)
                </label>
                <input
                  id="teacher-target-student"
                  list="teacher-roster-options"
                  type="text"
                  required
                  maxLength={24}
                  value={targetStudent}
                  onChange={(e) => setTargetStudent(e.target.value)}
                  placeholder="예: 2번 학생"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="teacher-relation-type"
                  className="block text-xs font-medium text-stone-700"
                >
                  관계 유형
                </label>
                <select
                  id="teacher-relation-type"
                  value={relationType}
                  onChange={(e) => setRelationType(e.target.value as RelationType)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-600 focus:outline-none"
                >
                  {RELATION_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="teacher-link-note"
                  className="block text-xs font-medium text-stone-700"
                >
                  관찰 메모 (선택)
                </label>
                <input
                  id="teacher-link-note"
                  type="text"
                  maxLength={100}
                  value={linkNote}
                  onChange={(e) => setLinkNote(e.target.value)}
                  placeholder="예: 모둠 활동 시 협업 잘 함"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-orange-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingLink}
                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {submittingLink ? '추가 중...' : '지도에 연결 추가'}
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-stone-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900">
                우리반 학생 명단 관리
              </h2>
              <p className="mt-1 text-xs text-stone-500 tabular-nums">
                현재 등록된 명단 {students.length}명 (매월 관계망 지도의 기본 노드로 유지됩니다)
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCreateDefaultRoster()}
              disabled={creatingRoster}
              className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-900 hover:bg-orange-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {creatingRoster ? '생성 중...' : '30명(1~30번) 기본 틀 추가'}
            </button>
          </div>

          <form onSubmit={handleAddStudent} className="mt-4 flex flex-wrap gap-2">
            <input
              type="text"
              required
              maxLength={24}
              value={newStudentLabel}
              onChange={(e) => setNewStudentLabel(e.target.value)}
              placeholder="이름 또는 번호 (예: 1번 김민수)"
              className="min-w-[160px] flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-orange-600 focus:outline-none"
            />
            <select
              value={newStudentGender}
              onChange={(e) => setNewStudentGender(e.target.value as StudentGender)}
              aria-label="성별 선택"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 focus:border-orange-600 focus:outline-none"
            >
              <option value="male">남학생</option>
              <option value="female">여학생</option>
            </select>
            <input
              type="text"
              maxLength={24}
              value={newStudentGroup}
              onChange={(e) => setNewStudentGroup(e.target.value)}
              placeholder="모둠 (선택)"
              className="w-24 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 focus:border-orange-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={addingStudent}
              className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              추가
            </button>
          </form>

          {students.length > 0 && (
            <div className="mt-4 max-h-48 overflow-y-auto rounded-lg border border-stone-200 divide-y divide-stone-100">
              {students.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedLabel(st.label)}
                    className="flex items-center gap-2 text-left hover:text-orange-700 cursor-pointer"
                  >
                    <span className="font-semibold text-stone-900">{st.label}</span>
                    <span className="text-stone-400" aria-hidden="true">·</span>
                    <span className={st.gender === 'male' ? 'text-sky-700' : 'text-orange-700'}>
                      {st.gender === 'male' ? '남' : '여'}
                    </span>
                    {st.group_name && (
                      <>
                        <span className="text-stone-400" aria-hidden="true">·</span>
                        <span className="text-stone-500">{st.group_name}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteStudent(st.id, st.label)}
                    aria-label={`${st.label} 명단에서 삭제`}
                    className="text-stone-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
