import { getWorld } from "workflow/runtime";
import { parseStepName, parseWorkflowName } from "workflow/observability";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const world = await getWorld();
    const [run, steps] = await Promise.all([
      world.runs.get(id, { resolveData: "none" }),
      world.steps.list({ runId: id, resolveData: "none" }),
    ]);
    return Response.json({
      run: {
        runId: run.runId,
        name: parseWorkflowName(run.workflowName)?.shortName ?? run.workflowName,
        status: run.status,
        startedAt: run.startedAt,
        completedAt: run.completedAt,
      },
      steps: steps.data.map((s) => ({
        stepId: s.stepId,
        name: parseStepName(s.stepName)?.shortName ?? s.stepName,
        status: s.status,
        attempt: s.attempt,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
      })),
    });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 404 });
  }
}
