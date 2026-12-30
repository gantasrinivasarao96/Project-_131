from pathlib import Path

from src.graph.dependency_extractor import extract_repository_imports

EXCLUDED_DIRS = {
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "site-packages",
    "node_modules",
    "build",
    "dist",
}


def _is_excluded(path: Path) -> bool:
    """Return True if any path component is an excluded directory."""
    return any(part in EXCLUDED_DIRS for part in path.parts)


def _module_names(root: Path, file_path: Path) -> set[str]:
    """Return importable module names for a Python file."""
    relative = file_path.relative_to(root)
    parts = (
        list(relative.parent.parts)
        if relative.name == "__init__.py"
        else list(relative.with_suffix("").parts)
    )

    if not parts:
        return set()

    names = {".".join(parts)}

    # Support src-layout imports that omit the top-level src directory only.
    if parts[0] == "src" and len(parts) > 1:
        names.add(".".join(parts[1:]))

    return names


def _package_parts(source_file: str) -> list[str]:
    """Return package parts for a repository-relative Python file."""
    path = Path(source_file)
    parts = (
        list(path.parent.parts)
        if path.name == "__init__.py"
        else list(path.with_suffix("").parts[:-1])
    )
    if parts and parts[0] == "src":
        parts = parts[1:]
    return parts


def _resolve_relative_import(
    source_file: str,
    imported_module: str,
) -> str | None:
    """Resolve a relative import to an absolute module name."""
    if not imported_module.startswith("."):
        return imported_module

    package_parts = _package_parts(source_file)
    level = len(imported_module) - len(imported_module.lstrip("."))
    module_tail = imported_module[level:]

    if level > len(package_parts):
        return None

    if level > 1:
        package_parts = package_parts[: -(level - 1)]

    if module_tail:
        package_parts.extend(module_tail.split("."))

    return ".".join(package_parts) or None


def _resolve_package_initializer(
    source_file: str,
    imported_module: str,
    module_to_file: dict[str, str],
) -> str | None:
    """Fall back to the nearest enclosing package __init__.py."""
    resolved = _resolve_relative_import(source_file, imported_module)
    if not resolved:
        return None

    parts = resolved.split(".")
    while parts:
        candidate = module_to_file.get(".".join(parts))
        if candidate is not None:
            return candidate
        parts.pop()
    return None


def build_dependency_graph(root: Path) -> dict:
    """Build a directed import dependency graph for a Python repository.

    Nodes represent Python files. Edges represent imports between files
    inside the repository. Generated and third-party directories are excluded.
    """
    root = Path(root).resolve()

    # Extract imports, then discard paths from excluded directories.
    imports_by_file = extract_repository_imports(root)
    imports_by_file = {
        relative_path: imports
        for relative_path, imports in imports_by_file.items()
        if not _is_excluded(Path(relative_path))
    }

    module_to_file: dict[str, str] = {}
    for relative_path in sorted(imports_by_file):
        file_path = root / relative_path
        for module_name in _module_names(root, file_path):
            module_to_file[module_name] = relative_path

    nodes = sorted(imports_by_file)
    edges: list[dict[str, str]] = []

    for relative_path in nodes:
        for imported in imports_by_file[relative_path]:
            target_module = _resolve_relative_import(relative_path, imported)
            if target_module is None:
                continue

            target_file = module_to_file.get(target_module)
            if target_file is None and imported.startswith("."):
                target_file = _resolve_package_initializer(
                    relative_path, imported, module_to_file
                )

            if target_file and target_file != relative_path:
                edges.append(
                    {
                        "source": relative_path,
                        "target": target_file,
                    }
                )

    # Deduplicate and sort for deterministic output.
    unique_edges = {
        (edge["source"], edge["target"])
        for edge in edges
    }

    return {
        "nodes": nodes,
        "edges": [
            {"source": source, "target": target}
            for source, target in sorted(unique_edges)
        ],
    }
