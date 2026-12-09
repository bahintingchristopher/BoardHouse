export type ActionResult = {
  status: "success" | "error";
  message: string;
};

export type ActionState = ActionResult | null;

export type DashboardFormAction = (
  previousState: ActionState,
  formData: FormData,
) => Promise<ActionResult>;
