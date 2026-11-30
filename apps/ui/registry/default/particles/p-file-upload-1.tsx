import { UploadIcon } from "lucide-react";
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
  return (
    <Field validationMode="onChange" className="w-full max-w-sm">
      <FieldLabel>Profile photo</FieldLabel>
      <FieldDescription>Select one image, up to 5 MB.</FieldDescription>
      <FileUpload accept="image/*" maxSize={5_000_000}>
        <FileUploadDropzone>
          <UploadIcon
            aria-hidden="true"
            className="size-6 text-muted-foreground"
          />
          <p>Drop your photo here</p>
          <FileUploadTrigger>Choose photo</FileUploadTrigger>
        </FileUploadDropzone>
        <FileUploadList />
      </FileUpload>
      <FieldError />
    </Field>
  );
}
