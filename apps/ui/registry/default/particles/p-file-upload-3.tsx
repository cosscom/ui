"use client";

import { useState } from "react";
import { Button } from "@/registry/default/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/registry/default/ui/field";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadList,
  FileUploadTrigger,
} from "@/registry/default/ui/file-upload";

export default function Particle() {
  const [submitted, setSubmitted] = useState<string[]>([]);
  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4"
      encType="multipart/form-data"
      onReset={() => setSubmitted([])}
      onSubmit={(event) => {
        event.preventDefault();
        const files = new FormData(event.currentTarget).getAll("attachments");
        setSubmitted(
          files
            .filter(
              (file): file is File => file instanceof File && file.size > 0,
            )
            .map((file) => file.name),
        );
      }}
    >
      <Field validationMode="onChange">
        <FieldLabel>Supporting documents</FieldLabel>
        <FieldDescription>
          Select up to three PDF files, 5 MB each.
        </FieldDescription>
        <FileUpload
          name="attachments"
          required
          multiple
          accept=".pdf"
          maxFiles={3}
          maxSize={5_000_000}
        >
          <FileUploadDropzone>
            <p>Drag documents here</p>
            <FileUploadTrigger>Choose documents</FileUploadTrigger>
          </FileUploadDropzone>
          <FileUploadList />
        </FileUpload>
        <FieldError />
      </Field>
      <div className="flex gap-2">
        <Button type="submit">Submit</Button>
        <Button type="reset" variant="outline">
          Reset
        </Button>
      </div>
      <output className="wrap-anywhere text-muted-foreground text-sm">
        {submitted.length > 0
          ? `Selected for submission: ${submitted.join(", ")}`
          : "This example does not send files to a server."}
      </output>
    </form>
  );
}
