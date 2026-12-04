import { useId, type ReactNode } from 'react';

interface PanelProps {
  id?: string;
  title: string;
  subtitle?: string;
  unit?: string;
  actions?: ReactNode;
  summary?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  highlighted?: boolean;
  flush?: boolean;
}

export function Panel({
  id,
  title,
  subtitle,
  unit,
  actions,
  summary,
  children,
  className,
  bodyClassName,
  highlighted,
  flush,
}: PanelProps) {
  const generatedId = useId();
  const titleId = `${id ?? generatedId}-title`;
  return (
    <section
      id={id}
      className={`panel${highlighted ? ' is-highlighted' : ''}${className ? ` ${className}` : ''}`}
      aria-labelledby={titleId}
    >
      <header className="panel__head">
        <div className="panel__heading">
          <h2 className="panel__title" id={titleId} tabIndex={-1}>
            {title}
          </h2>
          {unit && <span className="panel__unit">单位：{unit}</span>}
          {subtitle && <span className="panel__subtitle">{subtitle}</span>}
        </div>
        {actions ? <div className="panel__actions">{actions}</div> : null}
      </header>
      <div className={`panel__body${flush ? ' panel__body--flush' : ''}${bodyClassName ? ` ${bodyClassName}` : ''}`}>
        {summary ? <p className="panel__summary">{summary}</p> : null}
        {children}
      </div>
    </section>
  );
}
