import type { Component } from 'vue';
import type { ToolCategory } from '@/core/contracts';
import {
  Activity, AlignLeft, ArrowDownAZ, ArrowDownUp, ArrowLeftRight, AudioLines, BadgeCheck, Binary, BookOpen,
  Boxes, Braces, CalendarClock, CalendarDays, CalendarRange, CaseSensitive, ClipboardCheck, Clock, CodeXml,
  Database, DatabaseZap, Dices, Eraser, EthernetPort, EyeOff, FileCode2, FileDiff, FileDown, FileImage, FileOutput, FileType,
  FilePen, FilePenLine, FileSpreadsheet, FileText, Files, Filter, Fingerprint, Gauge, GitCompare, Globe,
  HardDrive, Hash, Image, Info, Key, KeyRound, ListChecks, ListFilter, ListMusic, ListOrdered, ListTree,
  Lock, Merge, Minimize2, MonitorDown, Network, NotebookPen, Plug, Quote, Regex, Replace, Scale, ScanSearch,
  Scissors, ScrollText, Sheet, ShieldCheck, Split, SquareTerminal, Stethoscope, TableProperties, Terminal,
  Calculator, Percent, Presentation, QrCode, ReceiptText, ScanLine, SpellCheck, Stamp, Timer, Users, Workflow, Wrench,
} from '@lucide/vue';

/** Icons named by tool manifests. Listed one by one so the build drops the rest of the library. */
const TOOL_ICONS: Record<string, Component> = {
  Activity, AlignLeft, ArrowDownAZ, ArrowDownUp, ArrowLeftRight, AudioLines, BadgeCheck, Binary, BookOpen,
  Boxes, Braces, CalendarClock, CalendarDays, CalendarRange, CaseSensitive, ClipboardCheck, Clock, CodeXml,
  Database, DatabaseZap, Dices, Eraser, EthernetPort, EyeOff, FileCode2, FileDiff, FileDown, FileImage, FileOutput, FileType,
  FilePen, FilePenLine, FileSpreadsheet, FileText, Files, Filter, Fingerprint, Gauge, GitCompare, Globe,
  HardDrive, Hash, Image, Info, Key, KeyRound, ListChecks, ListFilter, ListMusic, ListOrdered, ListTree,
  Lock, Merge, Minimize2, MonitorDown, Network, NotebookPen, Plug, Quote, Regex, Replace, Scale, ScanSearch,
  Scissors, ScrollText, Sheet, ShieldCheck, Split, SquareTerminal, Stethoscope, TableProperties, Terminal,
  Calculator, Percent, Presentation, QrCode, ReceiptText, ScanLine, SpellCheck, Stamp, Timer, Users, Workflow, Wrench,
};

export const CATEGORY_ICONS: Record<ToolCategory, Component> = {
  pdf: FileText,
  image: Image,
  audio: AudioLines,
  'sql-data': Database,
  'lists-tables': Sheet,
  'text-code': Braces,
  'encoding-crypto': Lock,
  'time-calc': Clock,
  'ops-diagnostics': Terminal,
};

export const hasToolIcon = (name: string): boolean => name in TOOL_ICONS;
export const toolIcon = (name: string): Component => TOOL_ICONS[name] ?? Wrench;
