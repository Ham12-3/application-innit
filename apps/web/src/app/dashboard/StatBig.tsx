interface Props {
  label: string;
  n: string;
  value: number | string;
  meta: string;
  accent?: boolean;
  err?: boolean;
  hi?: boolean;
  spark?: number[];
}

export default function StatBig({ label, n, value, meta, accent, err, hi, spark }: Props) {
  const valueStyle = err
    ? { color: 'var(--c-err)' }
    : accent
      ? { color: 'var(--accent)' }
      : {};
  return (
    <div
      className="stat"
      style={{
        paddingRight: 24,
        borderRight: '1px solid var(--rule-soft)',
      }}
    >
      <div className="stat-label">
        <span className="faint">{n}</span>
        {label}
      </div>
      <div className="stat-value num" style={valueStyle}>
        {value}
      </div>
      {spark && (
        <div className="spark" aria-hidden>
          {spark.map((v, i) => (
            <span
              key={i}
              className={hi && i === spark.length - 1 ? 'hi' : ''}
              style={{ height: `${Math.max(2, v * 2)}px` }}
            />
          ))}
        </div>
      )}
      <div className="stat-meta">
        <span>{meta}</span>
      </div>
    </div>
  );
}
