import {
  suggestNextTerminationStatus,
  terminationStatusObjective,
} from "@/domain/termination/terminationWorkflowPolicy";
import { ToolbarButton } from "../../shared/components/IndustrialButton";
import { terminationStatusLabel } from "./terminationShared";
import type { TerminationEditorProps } from "./TerminationProcessSections";

export function TerminationGuidancePanel({ process, onUpdate }: TerminationEditorProps) {
  const suggestedStatus = suggestNextTerminationStatus(process);
  return (
    <div className="industrial-message termination-guidance-panel">
      <div>
        <strong>Kündigungsanhörung-Statusführung</strong>
        <p>{terminationStatusObjective(process.status)}</p>
      </div>
      <div className="termination-guidance-actions">
        {suggestedStatus && (
          <ToolbarButton
            onClick={() =>
              void onUpdate(process.id, { status: suggestedStatus })
            }
          >
            Status vorschlagen: {terminationStatusLabel(suggestedStatus)}
          </ToolbarButton>
        )}
      </div>
    </div>
  );
}
