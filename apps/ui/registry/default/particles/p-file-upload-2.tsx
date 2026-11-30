"use client";

import { useEffect, useState } from "react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/registry/default/ui/field";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadList,
  FileUploadTrigger,
} from "@/registry/default/ui/file-upload";

export default function Particle() {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<Map<File, number>>(new Map());
  useEffect(() => {
    if (!files.some((file) => (progress.get(file) ?? 0) < 100)) return;
    // Demo only: the application owns upload transport and progress.
    const timer = window.setTimeout(() => {
      setProgress(
        (previous) =>
          new Map(
            files.map((file) => [
              file,
              Math.min(100, (previous.get(file) ?? 0) + 10),
            ]),
          ),
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [files, progress]);
  return (
    <Field validationMode="onChange" className="w-full max-w-sm">
      <FieldLabel>Attachments</FieldLabel>
      <FieldDescription>
        Up to three images or PDFs, 5 MB each. Progress is simulated.
      </FieldDescription>
      <FileUpload
        value={files}
        onValueChange={(next) => {
          setFiles(next);
          setProgress(
            (previous) =>
              new Map(next.map((file) => [file, previous.get(file) ?? 0])),
          );
        }}
        multiple
        maxFiles={3}
        maxSize={5_000_000}
        accept="image/*,.pdf"
      >
        <FileUploadDropzone>
          <p>Drag files here or choose them below</p>
          <FileUploadTrigger>Browse files</FileUploadTrigger>
        </FileUploadDropzone>
        <FileUploadList>
          {(file) => (
            <FileUploadItem file={file} progress={progress.get(file) ?? 0} />
          )}
        </FileUploadList>
      </FileUpload>
      <FieldError />
    </Field>
  );
}
