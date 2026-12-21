"use client";

import { ThemeDocumentRenderer } from "@/components/theme-renderer/theme-document";
import type { ThemeRenderContext } from "@/components/theme-renderer/context";
import type { ThemeDocument } from "@/lib/theme-editor/types";
import { cn } from "@/lib/cn";
import type { StudioDevice } from "@/components/theme-studio/types";
import type { PreviewMarket } from "@/lib/theme-editor/markets";

export function PreviewPane({
  document,
  context,
  templateId,
  device,
  inspect,
  selectedSectionId,
  selectedBlockId,
  market,
  onSelectSection,
  onSelectBlock,
  onAddSection,
}: {
  document: ThemeDocument;
  context: ThemeRenderContext;
  templateId: string;
  device: StudioDevice;
  inspect: boolean;
  selectedSectionId: string | null;
  selectedBlockId: string | null;
  market: PreviewMarket;
  onSelectSection: (sectionId: string) => void;
  onSelectBlock: (sectionId: string, blockId: string) => void;
  onAddSection: (afterSectionId: string) => void;
}) {
  const width = device === "mobile" ? 390 : device === "tablet" ? 820 : "100%";
  const framed = device !== "desktop";

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#e9ebef]">
      <div className="flex h-full min-h-0 justify-center overflow-hidden p-0 lg:p-3">
        <div
          key={device}
          className={cn(
            "relative h-full min-h-0 overflow-y-auto bg-white",
            framed
              ? "my-auto rounded-[26px] border-[6px] border-ink-800 shadow-[0_24px_70px_-24px_rgb(0_0_0/0.45)]"
              : "",
          )}
          style={{ width, maxWidth: "100%" }}
        >
          <style>{`
            [data-studio-preview][data-inspect="true"] [data-theme-section]:hover {
              outline: 1.5px dashed rgba(47, 92, 255, 0.5);
              outline-offset: -2px;
            }
            [data-studio-preview][data-inspect="true"] [data-theme-block]:hover {
              outline: 1px dashed rgba(47, 92, 255, 0.45);
              outline-offset: 2px;
            }
            [data-studio-preview][data-inspect="true"] a,
            [data-studio-preview][data-inspect="true"] button { cursor: pointer; }
          `}</style>
          <div
            data-studio-preview
            data-inspect={inspect ? "true" : "false"}
            className="min-h-full"
            onClickCapture={(event) => {
              if (inspect) return;
              const target = event.target as HTMLElement | null;
              const anchor = target?.closest("a");
              if (anchor) {
                event.preventDefault();
                event.stopPropagation();
              }
              if (target?.closest("form")) event.preventDefault();
            }}
          >
            <ThemeDocumentRenderer
              document={document}
              context={context}
              templateId={templateId}
              flags={{
                editable: inspect,
                selectedSectionId,
                selectedBlockId,
                onSelectSection,
                onSelectBlock,
                onAddSection,
                device,
                market: market === "all" ? undefined : market,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
