import type { ReactNode } from 'react';

interface PageHeadProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: string;
}

export function PageHead({ title, subtitle, actions, eyebrow }: PageHeadProps) {
  return (
    <header className="page-head">
      <div className="page-head__left">
        <h1 className="page-title" tabIndex={-1}>
          {title}
        </h1>
        {eyebrow ? <span className="page-eyebrow">{eyebrow}</span> : null}
        {subtitle ? <div className="page-subtitle">{subtitle}</div> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}
