import {
  Activity, AlignLeft, ArrowLeftRight, BarChart3, Binary, BookText, Braces, Briefcase, Calculator, CalendarClock, CalendarDays, CalendarRange,
  CircleOff, Clock, Code, Columns3, Combine, Copy, CopyMinus, Database, Eraser, Factory, FileCode, FileJson, FilePlus2, FileSearch, FileSpreadsheet,
  Filter, Gauge, GitCompare, GitMerge, HardDrive, Hourglass, Image, ImageDown, Layers, Link, ListChecks, ListTree, Merge, PenLine, Percent, Printer,
  Quote, Regex, RefreshCw, Ruler, Scaling, ScanSearch, Scissors, SearchX, Server, Sheet, ShieldCheck, Sigma, Sparkles, SpellCheck, SunMoon,
  TableProperties, Timer, Type, Workflow, Wrench, type LucideProps,
} from 'lucide-react'
import type { ComponentType } from 'react'

const MAP: Record<string, ComponentType<LucideProps>> = {
  Activity, AlignLeft, ArrowLeftRight, BarChart3, Binary, BookText, Braces, Briefcase, Calculator, CalendarClock, CalendarDays, CalendarRange,
  CircleOff, Clock, Code, Columns3, Combine, Copy, CopyMinus, Database, Eraser, Factory, FileCode, FileJson, FilePlus2, FileSearch, FileSpreadsheet,
  Filter, Gauge, GitCompare, GitMerge, HardDrive, Hourglass, Image, ImageDown, Layers, Link, ListChecks, ListTree, Merge, PenLine, Percent, Printer,
  Quote, Regex, RefreshCw, Ruler, Scaling, ScanSearch, Scissors, SearchX, Server, Sheet, ShieldCheck, Sigma, Sparkles, SpellCheck, SunMoon,
  TableProperties, Timer, Type, Workflow,
}

export function Icon({ name, ...p }: { name: string } & LucideProps) {
  const C = MAP[name] ?? Wrench
  return <C aria-hidden {...p} />
}
