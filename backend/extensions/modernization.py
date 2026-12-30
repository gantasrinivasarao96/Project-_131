"""Heuristic legacy modernization insights derived from Project 131 reports.

This is a NEW extension module. It does not modify any existing Project 131
source file and never labels heuristic suggestions as confirmed defects or
automated refactorings.
"""

from typing import Any


def build_modernization_insights(report: dict[str, Any]) -> dict[str, Any]:
    """Produce staged modernization guidance from real static/graph outputs."""
    graph_metrics = report.get("graph_metrics", {})
    in_degree = graph_metrics.get("in_degree", {})
    out_degree = graph_metrics.get("out_degree", {})
    cycles = report.get("dependency_cycles", {}).get("cycles", [])
    code_metrics = {
        item["file"]: item
        for item in report.get("code_metrics", [])
    }
    risk_by_file = {
        item["file"]: item
        for item in report.get("risk_baseline", {}).get("results", [])
    }
    nodes = report.get("dependency_graph", {}).get("nodes", [])

    cyclic_modules = {
        mod
        for group in cycles
        for mod in group.get("modules", [])
    }

    candidates = []
    for node in sorted(nodes):
        reasons = []
        inc = int(in_degree.get(node, 0))
        out = int(out_degree.get(node, 0))
        loc = int(code_metrics.get(node, {}).get("lines_of_code", 0))
        score = int(risk_by_file.get(node, {}).get("review_score", 0))

        if node in cyclic_modules:
            reasons.append("Member of a circular dependency group")
        if inc >= 3:
            reasons.append(f"High fan-in ({inc} dependents)")
        if out >= 3:
            reasons.append(f"High fan-out ({out} dependencies)")
        if loc >= 300:
            reasons.append(f"Large module ({loc} LOC)")

        if reasons:
            candidates.append(
                {
                    "file": node,
                    "in_degree": inc,
                    "out_degree": out,
                    "lines_of_code": loc,
                    "review_score": score,
                    "in_cycle": node in cyclic_modules,
                    "reasons": reasons,
                }
            )

    candidates.sort(
        key=lambda item: (
            -int(item["in_cycle"]),
            -item["review_score"],
            -item["in_degree"],
            item["file"],
        )
    )

    stages = [
        {
            "stage": 1,
            "title": "Baseline & Test Protection",
            "focus": (
                "Establish characterization tests around high fan-in modules "
                "and record parse errors or unavailable static-analysis tools."
            ),
            "target_count": sum(1 for c in candidates if c["in_degree"] >= 3),
        },
        {
            "stage": 2,
            "title": "Break Circular Dependencies",
            "focus": (
                "Review strongly connected dependency groups and introduce "
                "clear interfaces or shared contracts where appropriate."
            ),
            "target_count": len(cycles),
        },
        {
            "stage": 3,
            "title": "Decompose High-Coupling Modules",
            "focus": (
                "Split large or high fan-out modules along cohesive "
                "domain responsibilities after human review."
            ),
            "target_count": sum(
                1 for c in candidates if c["out_degree"] >= 3 or c["lines_of_code"] >= 300
            ),
        },
        {
            "stage": 4,
            "title": "Re-Analyze & Verify Regression Safety",
            "focus": (
                "Re-run Project 131 dependency, cycle, and static checks to "
                "confirm structural coupling decreased without regressions."
            ),
            "target_count": len(nodes),
        },
    ]

    return {
        "method": "heuristic_modernization_roadmap",
        "status": "new_extension_advisory",
        "cycle_group_count": len(cycles),
        "candidate_count": len(candidates),
        "candidates": candidates,
        "stages": stages,
        "interpretation": (
            "Advisory modernization guidance derived strictly from Project 131 "
            "dependency, cycle, code-metric, and baseline review outputs. "
            "No code is automatically modified."
        ),
    }
