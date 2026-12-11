"""Setup script: connects Part 1 (processed_md/) -> chunking (A) -> course databases (B).

    python build_index.py                 # uses processed_md/
    python build_index.py other_folder    # another markdown folder

Run it after Part 1 converts new material. Unchanged files cost nothing.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ingestion.chunker import chunk_file, file_hash, list_courses, list_files
from ingestion.vector_store import Library

if __name__ == "__main__":
    md_root = sys.argv[1] if len(sys.argv) > 1 else "processed_md"
    library = Library()

    course_dirs = list_courses(md_root)
    if not course_dirs:
        raise SystemExit(f"No course folders found in '{md_root}'. Run Part 1 (convert.py) first.")

    wanted = {d.name for d in course_dirs}
    for old in sorted(set(library.courses()) - wanted):      # course folder was deleted
        library.delete_course(old)

    for course_dir in course_dirs:
        print(f"Course: {course_dir.name}")
        library.sync_course(course_dir.name, list_files(course_dir), chunk_file, file_hash)