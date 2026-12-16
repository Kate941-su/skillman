import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { AgentId } from '../../shared/types';

// エージェントの色は index.css の --agent-* だけで決める
const AGENT_CLASS: Record<AgentId, string> = {
  claude: 'bg-agent-claude/15 text-agent-claude',
  cursor: 'bg-agent-cursor/15 text-agent-cursor',
  gemini: 'bg-agent-gemini/15 text-agent-gemini',
  codex: 'bg-agent-codex/15 text-agent-codex',
};

export function AgentBadge({
  agentId,
  children,
  className,
}: {
  agentId: AgentId;
  children: ReactNode;
  className?: string;
}) {
  return <Badge className={cn(AGENT_CLASS[agentId], className)}>{children}</Badge>;
}

/** パスの表示（等幅・折り返し可） */
export function PathText({ children, className }: { children: string; className?: string }) {
  return (
    <code className={cn('font-mono text-xs break-all text-muted-foreground', className)}>
      {children}
    </code>
  );
}

/** 一覧や詳細が空・読み込み中・エラーのときの一文 */
export function Message({
  tone = 'muted',
  children,
}: {
  tone?: 'muted' | 'error';
  children: ReactNode;
}) {
  return (
    <div
      className={cn('p-4 text-sm', tone === 'error' ? 'text-destructive' : 'text-muted-foreground')}
    >
      {children}
    </div>
  );
}
