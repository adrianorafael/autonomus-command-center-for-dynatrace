/** App header: navigation across the nine ACC screens, approvals badge, wall mode, settings and help. */
import React, { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { AppHeader, HelpMenu } from "@dynatrace/strato-components/layouts";
import { Button } from "@dynatrace/strato-components/buttons";
import { Tooltip } from "@dynatrace/strato-components/overlays";
import { MaximizeIcon, MinimizeIcon, SettingIcon } from "@dynatrace/strato-icons";
import { useAcc } from "../data/AccContext";

const WALL_ROUTES = ["/", "/slos", "/approvals", "/agents"];

/** Wall mode: full screen and slow rotation across the overview screens. Esc or the button stops it. */
function useWallMode(rotateSeconds: number) {
  const [on, setOn] = useState(false);
  const navigate = useNavigate();
  const loc = useLocation();
  const idx = useRef(0);
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setOn(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  useEffect(() => {
    if (!on) return;
    idx.current = Math.max(0, WALL_ROUTES.indexOf(loc.pathname));
    const t = window.setInterval(() => {
      idx.current = (idx.current + 1) % WALL_ROUTES.length;
      navigate(WALL_ROUTES[idx.current]);
    }, Math.max(10, rotateSeconds) * 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, rotateSeconds]);
  const toggle = async () => {
    if (on) {
      setOn(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    } else {
      setOn(true);
      await document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };
  return { on, toggle };
}

export const ShellHeader = () => {
  const { approvals, incidents, offline, config } = useAcc();
  const navigate = useNavigate();
  const pending = approvals.filter((a) => a.status === "pending").length;
  const live = incidents.filter((i) => i.major && i.status !== "resolved" && i.status !== "closed").length;
  const wall = useWallMode(config.wallMode.rotateSeconds);
  return (
    <AppHeader>
      <AppHeader.Navigation>
        {offline && <AppHeader.Logo appName="Autonomous Command Center" appIcon="/ui/assets/icons/acc-icon.svg" />}
        <AppHeader.NavigationItem as={NavLink} to="/" end>
          Mission Control
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/incidents" aria-label={live ? `Incidents, ${live} major in progress` : "Incidents"}>
          {live ? `Incidents (${live})` : "Incidents"}
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/approvals" aria-label={pending ? `Approvals, ${pending} waiting` : "Approvals"}>
          {pending ? `Approvals (${pending})` : "Approvals"}
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/slos">
          SLOs
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/governance">
          Governance
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/postmortems">
          Post-mortems
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/coverage">
          Coverage
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={NavLink} to="/agents">
          Agents
        </AppHeader.NavigationItem>
      </AppHeader.Navigation>
      <AppHeader.ActionItems>
        <AppHeader.ActionButton aria-label={wall.on ? "Leave wall mode" : "Wall mode: full screen, rotating overview"} onClick={() => void wall.toggle()} prefixIcon={wall.on ? <MinimizeIcon /> : <MaximizeIcon />}>
          {wall.on ? "Leave wall mode" : "Wall mode"}
        </AppHeader.ActionButton>
      </AppHeader.ActionItems>
      <AppHeader.Menus>
        <Tooltip text="Settings">
          <Button aria-label="Settings" onClick={() => navigate("/settings")}>
            <Button.Prefix>
              <SettingIcon />
            </Button.Prefix>
          </Button>
        </Tooltip>
        <HelpMenu
          entries={{
            whatsNew: "default",
            getStarted: { onSelect: () => navigate("/help") },
            documentation: [
              { label: "In-app guide", href: "/ui/help", onSelect: () => navigate("/help") },
              { label: "Agents and BPMN flows", href: "/ui/help#agents", onSelect: () => navigate("/help#agents") },
            ],
            about: "default",
          }}
        />
      </AppHeader.Menus>
    </AppHeader>
  );
};
