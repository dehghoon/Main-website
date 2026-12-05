import Gpt7HandoffRecovery from "./Gpt7HandoffRecovery";
import Gpt7PreviewSync from "./Gpt7PreviewSync";
import StructuralLabelingWorkspace from "./StructuralLabelingWorkspace";

export default function StructuralLabelingPage() {
  return (
    <>
      <StructuralLabelingWorkspace />
      <details className="labeling-technical-tools">
        <summary>GPT-7 handoff and technical tools</summary>
        <Gpt7HandoffRecovery />
        <Gpt7PreviewSync />
      </details>
    </>
  );
}
