import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type UploadOutcome } from "./handle";
import type { UploadFileType } from "@/db/schema";

/**
 * Builds a POST handler for a given upload file type. Accepts multipart form
 * data with one or more files under the field name "files" (or "file").
 * Supports drag-and-drop of multiple files in a single request.
 */
export function makeUploadRoute(fileType: UploadFileType) {
  return async function POST(req: NextRequest) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Expected multipart/form-data with a file." },
        { status: 400 },
      );
    }

    const files: File[] = [];
    for (const value of form.getAll("files")) {
      if (value instanceof File) files.push(value);
    }
    for (const value of form.getAll("file")) {
      if (value instanceof File) files.push(value);
    }
    if (files.length === 0) {
      return NextResponse.json(
        { error: "No files provided. Use form field 'files'." },
        { status: 400 },
      );
    }

    const snapshotDate = (form.get("snapshot_date") as string) || undefined;

    const outcomes: UploadOutcome[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const outcome = await handleUpload(fileType, file, { snapshotDate });
        outcomes.push(outcome);
        if (outcome.errors && outcome.errors.length) {
          errors.push(...outcome.errors.map((e) => `${file.name}: ${e}`));
        }
      } catch (err) {
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const anyParsed = outcomes.some(
      (o) => o.parseStatus === "parsed" || o.parseStatus === "stub",
    );
    return NextResponse.json(
      { fileType, outcomes, errors },
      { status: anyParsed ? 200 : 500 },
    );
  };
}
