import type { Registry } from "shadcn/schema";

export const hooks: Registry["items"] = [
  {
    name: "use-file-upload",
    type: "registry:hook",
    files: [{ path: "hooks/use-file-upload.ts", type: "registry:hook" }],
  },
  {
    dependencies: ["@base-ui/react"],
    files: [{ path: "hooks/use-composer-editor.ts", type: "registry:hook" }],
    name: "use-composer-editor",
    registryDependencies: [
      "@coss/composer-document",
      "@coss/composer-clipboard",
      "@coss/composer-query",
    ],
    type: "registry:hook",
  },
  {
    files: [
      {
        path: "hooks/use-media-query.ts",
        type: "registry:hook",
      },
    ],
    name: "use-media-query",
    type: "registry:hook",
  },
  {
    files: [
      {
        path: "hooks/use-copy-to-clipboard.ts",
        type: "registry:hook",
      },
    ],
    name: "use-copy-to-clipboard",
    type: "registry:hook",
  },
];
