import type { ReactNode } from 'react'

/** Sekcja panelu: nagłówek z opcjonalnym przełącznikiem po prawej. */
export const Section = ({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) => (
  <section className="section">
    <div className="section-head">
      <h3 className="section-title">{title}</h3>
      {aside}
    </div>
    {children}
  </section>
)
