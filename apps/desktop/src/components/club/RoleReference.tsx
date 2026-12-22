import { useMemo, useState } from 'react';
import type { TacticsCatalog, TacticsPhase } from '@shared/types';

const LINE_LABELS: Record<string, string> = {
  goalkeeper: '门将',
  defence: '防守线',
  midfield: '中场线',
  attack: '进攻线',
};

export function RoleReference({ catalog }: { catalog: TacticsCatalog }) {
  const [phase, setPhase] = useState<TacticsPhase>('in_possession');
  const rolesByGroup = useMemo(() => {
    const roles = catalog.roles.filter((role) => role.phase === phase);
    return catalog.slot_groups
      .map((group) => ({
        ...group,
        roles: roles.filter((role) => role.group === group.id),
      }))
      .filter((group) => group.roles.length > 0);
  }, [catalog, phase]);

  const phaseRoles = catalog.roles.filter((role) => role.phase === phase);
  const groupOrder = catalog.slot_groups.map((group) => group.id);
  const positionOrder = ['GK', 'DL', 'DC', 'DR', 'WBL', 'WBR', 'DM', 'ML', 'MC', 'MR', 'AML', 'AMC', 'AMR', 'STC', 'SW'];
  const positions = [...catalog.positions].sort(
    (a, b) => positionOrder.indexOf(a.code) - positionOrder.indexOf(b.code),
  );
  const rolesInGroupOrder = groupOrder;

  return (
    <section className="mt-8 space-y-6" data-testid="role-reference" id="role-reference">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="text-20 font-bold tracking-tight text-text-primary">FM 位置与职责手册</h2>
          <p className="mt-1 max-w-3xl text-12 leading-6 text-text-secondary">
            FM26/27 已取消防守 / 策应 / 进攻职责：每名球员分别选择一项有球职责与一项无球职责。
            这里列出全部 {catalog.meta.position_count} 个位置（含 1 个旧版位置）与{' '}
            {catalog.meta.role_count} 项阶段职责。
          </p>
        </div>
        <div className="flex flex-wrap gap-2 font-mono text-10 text-text-muted">
          <span className="chip">{catalog.meta.ip_role_count} 项有球职责</span>
          <span className="chip">{catalog.meta.oop_role_count} 项无球职责</span>
          <span className="chip">{catalog.meta.position_count} 个位置</span>
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-15 font-semibold text-text-primary">位置</h3>
          <p className="text-10 text-text-muted">
            位置代码沿用存档中的 15 项；SW（清道夫）已不在 FM26/27 阵型中出场。
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {positions.map((position) => (
            <article
              key={position.code}
              className={`rounded-panel border p-3 ${
                position.in_formation
                  ? 'border-line-subtle bg-surface-2/50'
                  : 'border-dashed border-line-strong bg-surface-2/25'
              }`}
              data-testid={`position-card-${position.code}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="rounded-chip border border-line-subtle bg-surface-1 px-1.5 py-0.5 font-mono text-11 font-bold text-text-primary">
                    {position.code}
                  </span>
                  <span className="text-13 font-semibold text-text-primary">{position.name_zh}</span>
                </div>
                <span className="text-10 text-text-muted">
                  {position.in_formation ? LINE_LABELS[position.line] ?? position.line : '旧版位置'}
                </span>
              </div>
              <div className="mt-0.5 text-10 font-medium text-text-muted">{position.name}</div>
              <p className="mt-1.5 text-11 leading-5 text-text-secondary">{position.description}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-15 font-semibold text-text-primary">阶段职责</h3>
            <p className="mt-1 text-11 leading-5 text-text-muted">
              职责名称与可担任位置按 FM26/27 公开职责资料整理；中文说明与契合评分为 PitchLens
              编辑内容，不是 Sports Interactive 官方数据。
            </p>
          </div>
          <div
            className="inline-flex rounded-control border border-line-subtle bg-surface-2 p-1"
            role="tablist"
            aria-label="职责阶段"
          >
            {(
              [
                { id: 'in_possession' as const, label: '有球职责', count: catalog.meta.ip_role_count, testId: 'role-phase-ip' },
                { id: 'out_of_possession' as const, label: '无球职责', count: catalog.meta.oop_role_count, testId: 'role-phase-oop' },
              ]
            ).map((tab) => {
              const active = phase === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={tab.testId}
                  data-active={active}
                  onClick={() => setPhase(tab.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-chip px-3 text-11 font-semibold transition-colors ${
                    active
                      ? 'bg-accent text-text-inverse'
                      : 'text-text-secondary hover:bg-surface-1 hover:text-text-primary'
                  }`}
                >
                  {tab.label}
                  <span className="font-mono text-10 tabular-nums opacity-80">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-line-subtle bg-surface-2/50 px-3 py-2 text-10 leading-4 text-text-muted"
          data-testid="role-count"
          data-count={phaseRoles.length}
        >
          <span>
            FM26/27 阶段职责模型：{catalog.meta.duties_note}
          </span>
          <span>部分职责只在特定阵型形态中出现，已按阵型动态过滤。</span>
        </div>

        <div className="space-y-6">
          {rolesByGroup.map((group) => (
            <div key={group.id} data-testid={`role-group-${group.id}`}>
              <div className="mb-2.5 flex items-center gap-2">
                <h4 className="text-13 font-bold text-text-primary">{group.label}</h4>
                <span className="h-px flex-1 bg-line-subtle" aria-hidden="true" />
                <span className="font-mono text-10 text-text-muted">{group.roles.length}</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {group.roles
                  .slice()
                  .sort(
                    (a, b) =>
                      rolesInGroupOrder.indexOf(a.group) - rolesInGroupOrder.indexOf(b.group) ||
                      a.name.localeCompare(b.name),
                  )
                  .map((role) => (
                    <article
                      key={role.key}
                      className="flex flex-col rounded-panel border border-line-subtle bg-surface-2/45 p-3"
                      data-testid={`role-card-${role.key.replace(':', '-')}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-13 font-semibold leading-5 text-text-primary">
                            {role.name_zh}
                          </div>
                          <div className="truncate text-10 font-medium text-text-muted" title={role.name}>
                            {role.name}
                            {role.alias ? ` · ${role.alias}` : ''}
                          </div>
                        </div>
                        {role.descriptor ? (
                          <span className="chip shrink-0">{role.descriptor}</span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-11 leading-5 text-text-secondary">{role.description}</p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {role.tags.map((tag) => (
                          <span key={tag} className="chip">
                            {tag}
                          </span>
                        ))}
                        <span className="chip border-accent/30 bg-accent-subtle text-accent">
                          {role.slot_labels.join(' / ')}
                        </span>
                      </div>
                    </article>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
