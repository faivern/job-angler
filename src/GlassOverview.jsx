import React from "react";
import { Bell, BriefcaseBusiness, Layers, Radar } from "lucide-react";

function Metric({ Icon, label, value, action, tone }) {
  const content = <>
    <span className="glassMetricIcon" aria-hidden="true"><Icon /></span>
    <span className="glassMetricText">
      <strong>{value.toLocaleString("en-US")}</strong><span>{label}</span>
    </span>
  </>;
  return action
    ? <button className="glassMetric" data-tone={tone} onClick={action}>{content}</button>
    : <div className="glassMetric" data-tone={tone}>{content}</div>;
}

export function GlassOverview({ matches, tracked, sources, unread, go, openAlerts }) {
  return <section className="glassOverview" aria-label="Job search overview">
    <Metric Icon={Radar} tone="mint" label="Matching jobs" value={matches} />
    <Metric Icon={BriefcaseBusiness} tone="violet" label="Tracked applications" value={tracked} action={() => go("Applications")} />
    <Metric Icon={Layers} tone="blue" label="Active sources" value={sources} action={() => go("Sources")} />
    <Metric Icon={Bell} tone="amber" label="Unread alerts" value={unread} action={openAlerts} />
  </section>;
}
