import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { tildify } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { AgentConfig, AgentId, ContextInfo, Scope } from '../../shared/types';
import { useCliJob } from '../hooks/useCliJob';
import { PathText } from './common';
import { TerminalLog } from './TerminalLog';

export function AddSkillModal({
  ctx,
  initialScope,
  onClose,
  onDone,
}: {
  ctx: ContextInfo;
  initialScope: Scope;
  onClose: () => void;
  onDone: (scope: Scope) => void;
}) {
  const { t } = useI18n();
  const [repo, setRepo] = useState('');
  const [scope, setScope] = useState<Scope>(initialScope);
  const [agents, setAgents] = useState<Set<AgentId>>(new Set(['claude']));
  const [skillNames, setSkillNames] = useState('');
  const { job, run, running } = useCliJob();

  const toggle = (id: AgentId, on: boolean) =>
    setAgents((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const dirOf = (a: AgentConfig) => (scope === 'global' ? a.globalDir : a.projectDir);
  const linkable = ctx.agents.filter((a) => !a.canonicalIn.includes(scope));
  const direct = ctx.agents.filter((a) => a.canonicalIn.includes(scope));
  const canSubmit = repo.trim() !== '' && !running;

  const submit = async () => {
    const names = skillNames
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const outcome = await run(`skills add ${repo.trim()}`, '/api/skills/add', {
      repo: repo.trim(),
      scope,
      // 正本を直接読むエージェントはサーバー側で必ず足す
      agents: [...agents].filter((id) => linkable.some((a) => a.id === id)),
      skillNames: names.length > 0 ? names : undefined,
    });
    if (outcome.ok) onDone(scope);
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // 実行中は閉じない
        if (!open && !running) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl" showCloseButton={!running}>
        <DialogHeader>
          <DialogTitle>{t('web.addSkill.title')}</DialogTitle>
          <DialogDescription>{t('web.addSkill.description')}</DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) void submit();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="add-repo">{t('web.addSkill.repo')}</Label>
            <Input
              id="add-repo"
              autoFocus
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder={t('web.addSkill.repoPlaceholder')}
              className="font-mono"
            />
          </div>

          <div className="grid gap-2">
            <Label>{t('web.addSkill.scope')}</Label>
            <RadioGroup
              value={scope}
              onValueChange={(v) => setScope(v as Scope)}
              className="flex flex-wrap gap-x-6 gap-y-2"
            >
              {(['global', 'project'] as const).map((s) => (
                <div key={s} className="flex items-center gap-2">
                  <RadioGroupItem
                    value={s}
                    id={`add-scope-${s}`}
                    disabled={s === 'project' && !ctx.project}
                  />
                  <Label htmlFor={`add-scope-${s}`} className="font-normal">
                    {s === 'global' ? 'Global' : 'Project'}
                    <PathText>
                      {s === 'project' && !ctx.project
                        ? t('web.project.needed')
                        : tildify(ctx.canonical[s], ctx.home)}
                    </PathText>
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          <div className="grid gap-2">
            <Label>{t('web.addSkill.agents')}</Label>
            {linkable.map((a) => (
              <div key={a.id} className="flex items-center gap-2">
                <Checkbox
                  id={`add-agent-${a.id}`}
                  checked={agents.has(a.id)}
                  onCheckedChange={(v) => toggle(a.id, v === true)}
                />
                <Label htmlFor={`add-agent-${a.id}`} className="font-normal">
                  {a.name}
                  <PathText>{tildify(dirOf(a), ctx.home)}</PathText>
                </Label>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              {t('web.addSkill.canonicalNote', {
                dir: tildify(ctx.canonical[scope], ctx.home),
                agents: direct.map((a) => a.name).join(t('web.listSeparator')),
              })}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="add-skills">
              {t('web.addSkill.names')}
              <span className="font-normal text-muted-foreground">
                {t('web.addSkill.namesHint')}
              </span>
            </Label>
            <Input
              id="add-skills"
              value={skillNames}
              onChange={(e) => setSkillNames(e.target.value)}
              placeholder={t('web.addSkill.namesPlaceholder')}
              className="font-mono"
            />
          </div>

          {job && <TerminalLog job={job} compact />}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={running}>
              {job && !job.running ? t('web.close') : t('web.cancel')}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {running ? t('web.addSkill.adding') : t('web.addSkill.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
