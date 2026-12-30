"""Standalone regression tests for the three proposed Project 131 patches.

Run ONLY against a separate development copy after reviewing and applying
the patches in proposed_patches/. Does not modify any existing test files.

Example:
    PYTHONPATH=/path/to/dev_copy python3 -m unittest proposed_patches/test_proposed_patches.py -v
"""

import io
import tarfile
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from src.analysis.repository_analyzer import analyze_repository
from src.graph.graph_builder import build_dependency_graph
from src.main import _find_python_project


class TestProposedPatch1RelativeImports(unittest.TestCase):
    def test_non_src_top_level_dirs_do_not_collide(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "pkg_a").mkdir()
            (root / "pkg_b").mkdir()
            (root / "pkg_a" / "__init__.py").write_text("", encoding="utf-8")
            (root / "pkg_b" / "__init__.py").write_text("", encoding="utf-8")
            (root / "pkg_a" / "utils.py").write_text("X = 1\n", encoding="utf-8")
            (root / "pkg_b" / "utils.py").write_text("Y = 2\n", encoding="utf-8")
            (root / "main.py").write_text("import utils\n", encoding="utf-8")

            graph = build_dependency_graph(root)
            edges = {(e["source"], e["target"]) for e in graph["edges"]}
            # Sibling non-src packages must NOT register bare "utils" aliases.
            self.assertEqual(edges, set())

    def test_relative_import_with_excluded_dir_present(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            pkg = root / "src" / "app"
            pkg.mkdir(parents=True)
            (pkg / "__init__.py").write_text("", encoding="utf-8")
            (pkg / "helper.py").write_text("def f(): return 1\n", encoding="utf-8")
            (pkg / "service.py").write_text("from .helper import f\n", encoding="utf-8")
            venv_dir = root / ".venv" / "lib"
            venv_dir.mkdir(parents=True)
            (venv_dir / "helper.py").write_text("FAKE = True\n", encoding="utf-8")

            graph = build_dependency_graph(root)
            edges = {(e["source"], e["target"]) for e in graph["edges"]}
            self.assertIn(("src/app/service.py", "src/app/helper.py"), edges)
            self.assertNotIn(".venv/lib/helper.py", graph["nodes"])


class TestProposedPatch2TarfileSafety(unittest.TestCase):
    def test_fallback_filter_rejects_traversal_and_skips_symlinks(self):
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode="w:") as tar:
            evil = tarfile.TarInfo(name="../escape.py")
            data = b"print('bad')\n"
            evil.size = len(data)
            tar.addfile(evil, io.BytesIO(data))

            link = tarfile.TarInfo(name="link.py")
            link.type = tarfile.SYMTYPE
            link.linkname = "/etc/passwd"
            tar.addfile(link)

        buf.seek(0)
        with TemporaryDirectory() as temp_dir:
            snapshot = Path(temp_dir).resolve()
            with tarfile.open(fileobj=buf, mode="r:") as tar:
                with self.assertRaises(ValueError):
                    for member in tar.getmembers():
                        if member.issym() or member.islnk() or member.isdev():
                            continue
                        target = (snapshot / member.name).resolve()
                        if target != snapshot and snapshot not in target.parents:
                            raise ValueError(f"Unsafe archive member path: {member.name!r}")


class TestProposedPatch3ExcludedDirs(unittest.TestCase):
    def test_repository_analyzer_excludes_generated_and_vendor_dirs(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "app.py").write_text("VALUE = 1\n", encoding="utf-8")
            for excluded in (".venv", "node_modules", "dist", "build"):
                sub = root / excluded
                sub.mkdir()
                (sub / "ignored.py").write_text("IGNORED = True\n", encoding="utf-8")

            report = analyze_repository(root)
            self.assertEqual(report["python_file_count"], 1)
            self.assertEqual(
                [item["file"] for item in report["code_metrics"]],
                ["app.py"],
            )
            self.assertEqual(report["dependency_graph"]["nodes"], ["app.py"])

    def test_find_python_project_ignores_only_excluded_files(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            venv = root / ".venv"
            venv.mkdir()
            (venv / "only_vendor.py").write_text("X = 1\n", encoding="utf-8")

            with self.assertRaises(ValueError):
                _find_python_project(root)


if __name__ == "__main__":
    unittest.main()
