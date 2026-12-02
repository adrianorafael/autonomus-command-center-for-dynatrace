/** Configuration panel the Workflows app shows for this ACC action. Inputs are set by the ACC workflow templates. */
import React from "react";
import { Text } from "@dynatrace/strato-components/typography";
import type { ActionWidget } from "@dynatrace-sdk/automation-action-utils";

const Widget: ActionWidget<Record<string, unknown>> = (props) => (
  <Text>
    This task is part of an Autonomous Command Center agent. Its inputs are set by the ACC workflow template:{" "}
    {JSON.stringify(props.value ?? {}).slice(0, 300)}
  </Text>
);

export default Widget;
