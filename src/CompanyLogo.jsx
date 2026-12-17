import React, { useEffect, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { api } from "./ui";

// One in-flight renderer call per employer; disk cache lives in the main process.
const requests = new Map();
export default function CompanyLogo({ company, big = false }) {
  const ref = useRef(null);
  const [image, setImage] = useState(null);
  useEffect(() => {
    let current = true;
    setImage(null);
    if (!company || !ref.current) return;
    let observer;
    function load() {
      if (!requests.has(company)) {
        if (requests.size >= 300) requests.delete(requests.keys().next().value);
        requests.set(company, api("companyLogo", { company }).catch(() => null));
      }
      requests.get(company).then(src => {
        if (current && typeof src === "string" && src.startsWith("data:image/png;base64,"))
          setImage({ company, src });
      });
    }
    if (typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      }, { rootMargin: "96px 0px" });
      observer.observe(ref.current);
    } else load();
    return () => { current = false; observer?.disconnect(); };
  }, [company]);
  return <span ref={ref} className={"companyLogo" + (big ? " big" : "")} aria-hidden="true">
    {image?.company === company ? (
      <img src={image.src} alt="" width={64} height={64} loading="lazy" decoding="async" onError={() => setImage(null)} />
    ) : <Building2 />}
  </span>;
}
