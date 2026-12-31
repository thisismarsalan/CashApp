"use client";

import { useMemo, useState } from "react";
import { CHART_COLORS, fmtPKR, monthShort } from "@/lib/finance";

export function GroupedBars({
  months,
  income,
  expenses,
}: {
  months: string[];
  income: number[];
  expenses: number[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...income, ...expenses);
  const W = 640;
  const H = 230;
  const padL = 8;
  const padB = 26;
  const chartH = H - padB - 12;
  const groupW = (W - padL * 2) / Math.max(1, months.length);
  const barW = Math.min(26, groupW * 0.34);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Monthly income and expenses chart">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={padL} x2={W - padL} y1={12 + chartH * (1 - f)} y2={12 + chartH * (1 - f)} stroke="#e6ede9" strokeDasharray="3 4" />
        ))}
        {months.map((mk, i) => {
          const cx = padL + groupW * i + groupW / 2;
          const ih = (income[i] / max) * chartH;
          const eh = (expenses[i] / max) * chartH;
          const base = 12 + chartH;
          return (
            <g
              key={mk}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer" }}
            >
              <rect x={cx - groupW / 2} y={8} width={groupW} height={chartH + 4} fill={hover === i ? "#f0f7f4" : "transparent"} rx={6} />
              <rect x={cx - barW - 3} y={base - ih} width={barW} height={Math.max(ih, income[i] > 0 ? 2 : 0)} rx={5} fill="#0f766e" />
              <rect x={cx + 3} y={base - eh} width={barW} height={Math.max(eh, expenses[i] > 0 ? 2 : 0)} rx={5} fill="#f59e0b" />
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="12" fill="#64756d" fontWeight={hover === i ? 700 : 500}>
                {monthShort(mk)}
              </text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div style={{ fontSize: 13, color: "#37504a", background: "#f0f7f4", borderRadius: 9, padding: "7px 11px" }}>
          <strong>{months[hover]}</strong> — Income {fmtPKR(income[hover])} · Expenses {fmtPKR(expenses[hover])}
        </div>
      )}
      <div className="legend">
        <span><i className="dot" style={{ background: "#0f766e" }} /> Income</span>
        <span><i className="dot" style={{ background: "#f59e0b" }} /> Expenses</span>
      </div>
    </div>
  );
}

export function Donut({
  data,
}: {
  data: { label: string; value: number }[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  const slices = useMemo(() => {
    if (total <= 0) return [];
    let acc = 0;
    return data
      .filter((d) => d.value > 0)
      .map((d, i) => {
        const frac = d.value / total;
        const start = acc;
        acc += frac;
        return { ...d, frac, start, color: CHART_COLORS[i % CHART_COLORS.length] };
      });
  }, [data, total]);

  if (total <= 0) {
    return <p style={{ color: "#64756d", fontSize: 13.5 }}>No data for this period yet.</p>;
  }
  const R = 70;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
      <svg viewBox="0 0 180 180" width="172" height="172" role="img" aria-label="Breakdown chart">
        <circle cx="90" cy="90" r={R} fill="none" stroke="#edf2ef" strokeWidth="26" />
        {slices.map((s, i) => {
          const dash = s.frac * C;
          const el = (
            <circle
              key={s.label}
              cx="90" cy="90" r={R} fill="none"
              stroke={s.color} strokeWidth={hover === i ? 32 : 26}
              strokeDasharray={`${dash} ${C - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 90 90)"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer", transition: "stroke-width .15s" }}
            />
          );
          offset += dash;
          return el;
        })}
        <text x="90" y="86" textAnchor="middle" fontSize={hover !== null ? 15 : 13} fontWeight="800" fill="#0e241f">
          {hover !== null ? `${Math.round(slices[hover].frac * 100)}%` : fmtPKR(total).replace("Rs. ", "")}
        </text>
        <text x="90" y="104" textAnchor="middle" fontSize="10.5" fill="#64756d">
          {hover !== null ? slices[hover].label : "Total"}
        </text>
      </svg>
      <div style={{ flex: "1 1 180px", fontSize: 13 }}>
        {slices.map((s, i) => (
          <div
            key={s.label}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 6px", borderRadius: 7, background: hover === i ? "#f0f7f4" : "transparent", cursor: "default" }}
          >
            <i className="dot" style={{ background: s.color }} />
            <span style={{ flex: 1 }}>{s.label}</span>
            <strong>{fmtPKR(s.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AreaLine({
  labels,
  values,
  color = "#2563eb",
  format = (v: number) => fmtPKR(v),
}: {
  labels: string[];
  values: number[];
  color?: string;
  format?: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 210;
  const pad = 14;
  const padB = 26;
  const chartH = H - padB - 14;
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const x = (i: number) => pad + (i * (W - pad * 2)) / Math.max(1, labels.length - 1 || 1);
  const y = (v: number) => 12 + chartH * (1 - (v - min) / range);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const area = `${pad},${12 + chartH} ${pts} ${x(values.length - 1)},${12 + chartH}`;

  if (values.length === 0) return <p style={{ color: "#64756d", fontSize: 13.5 }}>No data yet.</p>;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Trend chart">
        {[0.5, 1].map((f) => (
          <line key={f} x1={pad} x2={W - pad} y1={12 + chartH * (1 - f)} y2={12 + chartH * (1 - f)} stroke="#e6ede9" strokeDasharray="3 4" />
        ))}
        <polygon points={area} fill={color} opacity="0.12" />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "pointer" }}>
            <circle cx={x(i)} cy={y(v)} r={hover === i ? 6 : 3.5} fill="#fff" stroke={color} strokeWidth="2.5" />
            <rect x={x(i) - 22} y={12} width="44" height={chartH} fill="transparent" />
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11.5" fill="#64756d">
            {l}
          </text>
        ))}
      </svg>
      {hover !== null && (
        <div style={{ fontSize: 13, color: "#37504a", background: "#f0f7f4", borderRadius: 9, padding: "7px 11px" }}>
          <strong>{labels[hover]}</strong> — {format(values[hover])}
        </div>
      )}
    </div>
  );
}

export function HBarList({
  data,
  colorFor,
}: {
  data: { label: string; value: number }[];
  colorFor: (label: string, i: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      {data.map((d, i) => (
        <div className="bar-row" key={d.label}>
          <span>{d.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ display: "block", width: `${(d.value / max) * 100}%`, background: colorFor(d.label, i) }} />
          </span>
          <span className="bar-val">{fmtPKR(d.value)}</span>
        </div>
      ))}
      {data.length === 0 && <p style={{ color: "#64756d", fontSize: 13.5 }}>No data yet.</p>}
    </div>
  );
}
