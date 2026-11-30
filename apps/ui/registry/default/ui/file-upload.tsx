"use client";

import { useRender } from "@base-ui/react/use-render";
import { FileIcon, XIcon } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { FileUploadOptions } from "@/registry/default/hooks/use-file-upload";
import { useFileUpload } from "@/registry/default/hooks/use-file-upload";
import { cn } from "@/registry/default/lib/utils";
import { Button } from "@/registry/default/ui/button";
import { FieldControl, FieldValidity } from "@/registry/default/ui/field";
import { Progress } from "@/registry/default/ui/progress";

type ControlState = {
  disabled: boolean;
  invalid: boolean;
  labelledBy?: string;
  describedBy?: string;
};
type UploadContext = {
  state: ReturnType<typeof useFileUpload>[0];
  actions: ReturnType<typeof useFileUpload>[1];
  control: ControlState;
  setControl: (state: ControlState) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
};
const FileUploadContext = createContext<UploadContext | null>(null);
function useUpload(): UploadContext {
  const context = useContext(FileUploadContext);
  if (!context) throw new Error("File upload parts must be inside FileUpload.");
  return context;
}

interface FileUploadProps
  extends Omit<ComponentProps<"div">, "defaultValue" | "onChange">,
    FileUploadOptions {
  name?: string;
  required?: boolean;
  id?: string;
}

function UploadValidityObserver({ message }: { message: string }): null {
  const { actions } = useUpload();
  useLayoutEffect(() => {
    actions.reconcileFieldError(message);
  });
  return null;
}

function UploadInput({
  inputProps,
  disabled,
}: {
  inputProps: ComponentProps<"input">;
  disabled: boolean;
}): ReactElement {
  const { setControl, triggerRef } = useUpload();
  const invalid =
    inputProps["aria-invalid"] === true ||
    inputProps["aria-invalid"] === "true";
  const labelledBy = inputProps["aria-labelledby"];
  const describedBy = inputProps["aria-describedby"];
  useLayoutEffect(() => {
    setControl({ disabled, invalid, labelledBy, describedBy });
  }, [disabled, invalid, labelledBy, describedBy, setControl]);
  return (
    <>
      <input
        {...inputProps}
        onFocus={(event) => {
          inputProps.onFocus?.(event);
          triggerRef.current?.focus();
        }}
        onInvalid={(event) => {
          inputProps.onInvalid?.(event);
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      />
      {invalid ? (
        <FieldValidity>
          {({ errors }) => (
            <UploadValidityObserver message={errors.join("\n")} />
          )}
        </FieldValidity>
      ) : (
        <UploadValidityObserver message="" />
      )}
    </>
  );
}

function FileUpload({
  accept,
  multiple,
  maxFiles,
  maxSize,
  disabled = false,
  value,
  defaultValue,
  onValueChange,
  onFileReject,
  name,
  form,
  required,
  id,
  className,
  children,
  ...props
}: FileUploadProps): ReactElement {
  const [state, actions] = useFileUpload({
    accept,
    multiple,
    maxFiles,
    maxSize,
    disabled,
    value,
    defaultValue,
    onValueChange,
    onFileReject,
    form,
  });
  const [control, setControl] = useState<ControlState>({
    disabled,
    invalid: false,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const generatedId = useId();
  return (
    <FileUploadContext.Provider
      value={{ state, actions, control, setControl, triggerRef }}
    >
      <div
        className={cn(
          "flex w-full flex-col gap-3 has-disabled:opacity-64",
          className,
        )}
        data-slot="file-upload"
        data-disabled={control.disabled || undefined}
        data-invalid={control.invalid || undefined}
        {...props}
      >
        <FieldControl
          accept={accept}
          multiple={multiple}
          name={name}
          form={form}
          required={required}
          disabled={disabled}
          id={id ?? generatedId}
          type="file"
          ref={actions.inputRef}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={actions.handleFileChange}
          onInvalid={actions.handleInvalid}
          onClick={(event) => {
            event.preventDefault();
            actions.openFileDialog();
          }}
          render={(inputProps, fieldState) => (
            <UploadInput
              inputProps={inputProps as ComponentProps<"input">}
              disabled={fieldState.disabled}
            />
          )}
        />
        <input
          type="file"
          hidden
          aria-hidden="true"
          tabIndex={-1}
          data-slot="file-upload-picker"
          ref={actions.pickerRef}
          accept={accept}
          multiple={multiple}
          disabled={control.disabled || disabled}
          onChange={actions.handleFileChange}
        />
        {children}
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {state.rejections.map((error) => error.message).join(" ")}
        </span>
      </div>
    </FileUploadContext.Provider>
  );
}

function FileUploadDropzone({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  const { state, actions, control } = useUpload();
  return (
    <div
      role="group"
      className={cn(
        "flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-input border-dashed bg-background p-6 text-center text-sm data-dragging:border-ring data-invalid:border-destructive/64 data-dragging:bg-accent",
        className,
      )}
      data-slot="file-upload-dropzone"
      data-dragging={state.isDragging || undefined}
      data-disabled={control.disabled || undefined}
      data-invalid={control.invalid || undefined}
      {...props}
      onDragEnter={(event) => {
        props.onDragEnter?.(event);
        if (!event.defaultPrevented) actions.handleDragEnter(event);
      }}
      onDragLeave={(event) => {
        props.onDragLeave?.(event);
        if (!event.defaultPrevented) actions.handleDragLeave(event);
      }}
      onDragOver={(event) => {
        props.onDragOver?.(event);
        if (!event.defaultPrevented) actions.handleDragOver(event);
      }}
      onDrop={(event) => {
        props.onDrop?.(event);
        if (!event.defaultPrevented) actions.handleDrop(event);
      }}
    />
  );
}

function FileUploadTrigger({
  onClick,
  disabled,
  ...props
}: ComponentProps<typeof Button>): ReactElement {
  const { actions, control, triggerRef } = useUpload();
  return useRender({
    defaultTagName: "button",
    ref: triggerRef,
    render: (
      <Button
        variant="outline"
        type="button"
        aria-labelledby={control.labelledBy}
        aria-describedby={control.describedBy}
        aria-invalid={control.invalid || undefined}
        {...props}
        disabled={disabled || control.disabled}
        data-slot="file-upload-trigger"
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) actions.openFileDialog();
        }}
      />
    ),
  });
}

interface FileUploadListProps extends Omit<ComponentProps<"ul">, "children"> {
  children?: (file: File) => ReactNode;
}
function FileUploadList({
  className,
  children,
  ...props
}: FileUploadListProps): ReactElement | null {
  const { state, actions } = useUpload();
  if (state.files.length === 0) return null;
  return (
    <ul
      className={cn("flex w-full flex-col gap-2", className)}
      data-slot="file-upload-list"
      {...props}
    >
      {state.files.map((file) => (
        <li key={actions.getFileId(file)}>
          {children ? children(file) : <FileUploadItem file={file} />}
        </li>
      ))}
    </ul>
  );
}
interface FileUploadItemProps extends ComponentProps<"div"> {
  file: File;
  progress?: number | null;
}
function FileUploadItem({
  file,
  progress,
  children,
  className,
  ...props
}: FileUploadItemProps): ReactElement {
  const { actions, control, state } = useUpload();
  const [preview, setPreview] = useState<string>();
  const removal = useRef<{
    button: HTMLButtonElement;
    root: Element | null;
    index: number;
  } | null>(null);
  useLayoutEffect(
    () => (): void => {
      const request = removal.current;
      if (
        !request ||
        request.button.ownerDocument.activeElement !== request.button
      )
        return;
      queueMicrotask(() => {
        const doc = request.button.ownerDocument;
        if (
          !request.root?.isConnected ||
          (doc.activeElement !== doc.body &&
            doc.activeElement !== request.button)
        )
          return;
        const buttons = request.root.querySelectorAll<HTMLButtonElement>(
          '[data-slot="file-upload-item"] button',
        );
        (
          buttons[Math.min(request.index, buttons.length - 1)] ??
          request.root.querySelector<HTMLButtonElement>(
            '[data-slot="file-upload-trigger"]',
          )
        )?.focus();
      });
    },
    [],
  );
  useEffect(() => {
    if (!file.type.startsWith("image/")) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-input p-3 text-sm",
        className,
      )}
      data-slot="file-upload-item"
      data-file-name={file.name}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex min-w-0 items-center gap-3">
            {preview ? (
              <img
                src={preview}
                alt=""
                className="size-10 shrink-0 rounded object-cover"
              />
            ) : (
              <FileIcon
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="wrap-anywhere">{file.name}</span>
              <span className="text-muted-foreground text-xs">
                {new Intl.NumberFormat(undefined, {
                  style: "unit",
                  unit: "byte",
                  unitDisplay: "short",
                }).format(file.size)}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${file.name}`}
              disabled={control.disabled}
              onClick={(event) => {
                const button = event.currentTarget;
                const index = state.files.indexOf(file);
                const root = button.closest('[data-slot="file-upload"]');
                removal.current = { button, root, index };
                actions.removeFile(file);
              }}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </div>
          {progress !== undefined && (
            <Progress
              value={progress}
              aria-label={`Upload progress for ${file.name}`}
            />
          )}
        </>
      )}
    </div>
  );
}

export {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
  FileUploadList,
  FileUploadItem,
};
export type { FileUploadProps, FileUploadListProps, FileUploadItemProps };
