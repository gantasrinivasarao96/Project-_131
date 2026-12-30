"""Standalone escaped HTML report exporter for Project 131."""

import html
from typing import Any


def _esc(value: Any) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def render_html_report(record: dict[str, Any]) -> str:
    """Render a self-contained, safely escaped HTML report from a real record."""
    report = record.get("report", {})
    repo_name = report.get("repository") or record.get("repository_name") or "unknown"
    graph_metrics = report.get("graph_metrics", {})
    cycles = report.get("dependency_cycles", {})
    static = report.get("static_analysis", {})
    ruff = static.get("ruff", {})
    bandit = static.get("bandit", {})
    risk = report.get("risk_baseline", {})
    recs = report.get("refactoring_recommendations", {})
    code_metrics = report.get("code_metrics", [])
    parse_errors = report.get("parse_errors", [])
    limitations = record.get("limitations", [])

    risk_rows = "".join(
        f"<tr>"
        f"<td class='mono'>{_esc(item.get('file'))}</td>"
        f"<td>{_esc(item.get('review_score'))} / {_esc(item.get('maximum_score', 4))}</td>"
        f"<td><span class='badge badge-{_esc(item.get('review_priority'))}'>{_esc(item.get('review_priority'))}</span></td>"
        f"<td>{_esc(', '.join(e.get('type', '') for e in item.get('evidence', [])) or 'none')}</td>"
        f"</tr>"
        for item in risk.get("results", [])
    )

    metric_rows = "".join(
        f"<tr>"
        f"<td class='mono'>{_esc(item.get('file'))}</td>"
        f"<td>{_esc(item.get('lines_of_code'))}</td>"
        f"<td>{_esc(item.get('function_count'))}</td>"
        f"<td>{_esc(item.get('class_count'))}</td>"
        f"<td>{_esc(item.get('import_count'))}</td>"
        f"<td>{_esc(graph_metrics.get('in_degree', {}).get(item.get('file'), 0))}</td>"
        f"<td>{_esc(graph_metrics.get('out_degree', {}).get(item.get('file'), 0))}</td>"
        f"</tr>"
        for item in code_metrics
    )

    cycle_items = "".join(
        f"<li><strong>{_esc(c.get('type'))}</strong> (size {_esc(c.get('size'))}): "
        f"<span class='mono'>{_esc(' -> '.join(c.get('modules', [])))}</span></li>"
        for c in cycles.get("cycles", [])
    ) or "<li>No dependency cycles detected in the analyzed static import graph.</li>"

    rec_items = "".join(
        f"<li><span class='mono'>{_esc(r.get('file'))}</span> "
        f"<strong>[{_esc(r.get('type'))} / {_esc(r.get('priority'))}]</strong>: "
        f"{_esc(r.get('reason'))} <em>{_esc(r.get('recommendation'))}</em></li>"
        for r in recs.get("recommendations", [])
    ) or "<li>No heuristic refactoring suggestions triggered under current thresholds.</li>"

    lim_items = "".join(f"<li>{_esc(lim)}</li>" for lim in limitations) or (
        "<li>Core static analysis only; runtime behavior is not executed.</li>"
    )

    parse_error_block = ""
    if parse_errors:
        pe_rows = "".join(
            f"<li><span class='mono'>{_esc(e.get('file'))}</span>: {_esc(e.get('error'))}</li>"
            for e in parse_errors
        )
        parse_error_block = f"<section><h2>Parse Errors ({len(parse_errors)})</h2><ul>{pe_rows}</ul></section>"

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Project 131 Report — {_esc(repo_name)}</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.5; }}
  main {{ max-width: 1040px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; }}
  h1 {{ margin: 0 0 6px; font-size: 24px; }}
  h2 {{ margin: 28px 0 12px; font-size: 17px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }}
  .meta {{ color: #475569; font-size: 13px; margin-bottom: 20px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 16px 0 24px; }}
  .card {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; }}
  .card .label {{ font-size: 12px; color: #64748b; }}
  .card .value {{ font-size: 22px; font-weight: 700; margin-top: 4px; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }}
  th, td {{ border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; vertical-align: top; }}
  th {{ background: #f1f5f9; font-weight: 600; }}
  .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; }}
  .notice {{ background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 14px; font-size: 13px; color: #92400e; margin: 12px 0; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; text-transform: uppercase; }}
  .badge-high {{ background: #fee2e2; color: #991b1b; }}
  .badge-medium {{ background: #fef3c7; color: #92400e; }}
  .badge-low {{ background: #dcfce7; color: #166534; }}
  ul {{ padding-left: 20px; font-size: 13px; }}
  li {{ margin-bottom: 6px; }}
  @media print {{ body {{ background: #fff; padding: 0; }} main {{ border: none; padding: 0; }} }}
</style>
</head>
<body>
<main>
  <h1>Project 131 — Repository Analysis Report</h1>
  <div class="meta">
    Repository: <span class="mono">{_esc(repo_name)}</span> ·
    Analysis ID: <span class="mono">{_esc(record.get('id'))}</span> ·
    Engine Mode: {_esc(record.get('engine_mode'))} ·
    Python: {_esc(record.get('python_version'))} ·
    Generated: {_esc(record.get('created_at'))}
  </div>

  <div class="notice">
    <strong>Methodological Notice:</strong> Review-priority scores (0–4) are transparent rule-based heuristics,
    <em>not</em> defect probabilities or trained machine-learning predictions.
    Static-analysis cleanliness does not prove a repository is free of defects or vulnerabilities.
  </div>

  <div class="grid">
    <div class="card"><div class="label">Python Files</div><div class="value">{_esc(report.get('python_file_count', 0))}</div></div>
    <div class="card"><div class="label">Dependency Nodes</div><div class="value">{_esc(graph_metrics.get('node_count', 0))}</div></div>
    <div class="card"><div class="label">Dependency Edges</div><div class="value">{_esc(graph_metrics.get('edge_count', 0))}</div></div>
    <div class="card"><div class="label">Cycle Groups</div><div class="value">{_esc(cycles.get('cycle_group_count', 0))}</div></div>
    <div class="card"><div class="label">Ruff Status</div><div class="value" style="font-size:16px">{_esc(ruff.get('status', 'unavailable'))} ({len(ruff.get('findings', []))})</div></div>
    <div class="card"><div class="label">Bandit Status</div><div class="value" style="font-size:16px">{_esc(bandit.get('status', 'unavailable'))} ({len(bandit.get('findings', []))})</div></div>
  </div>

  <section>
    <h2>Review-Priority Baseline (Heuristic — Not Defect Probability)</h2>
    <p style="font-size:13px;color:#475569">{_esc(risk.get('interpretation'))}</p>
    <table>
      <thead><tr><th>Module</th><th>Score</th><th>Priority</th><th>Evidence</th></tr></thead>
      <tbody>{risk_rows}</tbody>
    </table>
  </section>

  <section>
    <h2>Dependency Cycles (Tarjan SCC)</h2>
    <ul>{cycle_items}</ul>
  </section>

  <section>
    <h2>Code &amp; Graph Metrics</h2>
    <table>
      <thead><tr><th>File</th><th>LOC</th><th>Functions</th><th>Classes</th><th>Imports</th><th>In-Degree</th><th>Out-Degree</th></tr></thead>
      <tbody>{metric_rows}</tbody>
    </table>
  </section>

  <section>
    <h2>Refactoring Recommendations (Advisory Only)</h2>
    <ul>{rec_items}</ul>
  </section>

  {parse_error_block}

  <section>
    <h2>Recorded Limitations &amp; Tool Availability</h2>
    <ul>{lim_items}</ul>
  </section>
</main>
</body>
</html>
"""
