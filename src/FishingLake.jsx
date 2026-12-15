import React from "react";

// The rod tip, line and briefcase share an anchor so the catch can swing as one.
export const FishingLake = React.memo(function FishingLake() {
  return (
    <svg className="fishingLake" viewBox="0 0 540 174" aria-hidden="true">
      <defs>
        <linearGradient id="evening" x2="0" y2="1">
          <stop stopColor="#0d2062" />
          <stop offset=".58" stopColor="#2766cc" />
          <stop offset="1" stopColor="#85ceff" />
        </linearGradient>
        <radialGradient id="moonlight">
          <stop stopColor="#ceefff" stopOpacity=".56" />
          <stop offset="1" stopColor="#71bfff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lake" x2="0" y2="1">
          <stop stopColor="#51b1ff" />
          <stop offset=".36" stopColor="#2375d5" />
          <stop offset="1" stopColor="#0a3279" />
        </linearGradient>
        <linearGradient id="catch" x2="0" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#abe3ff" />
        </linearGradient>
        <path
          id="pine"
          d="M0 0 -4 12 -2 11 -7 20 -4 19 -10 29 -6 28 -12 38 -2 36 -2 42 2 42 2 36 12 38 6 28 10 29 4 19 7 20 2 11 4 12Z"
        />
        <g id="grove">
          {[0.46, 0.75, 0.56, 1, 0.6, 0.77, 0.44, 0.53, 0.27, 0.39, 0.2].map(
            (s, i) => (
              <use
                key={i}
                href="#pine"
                transform={`translate(${i * 10} ${-s * 40}) scale(${s})`}
              />
            ),
          )}
        </g>
      </defs>
      <path fill="url(#evening)" d="M0 0H540V112H0z" />
      <circle cx="406" cy="50" r="95" fill="url(#moonlight)" />
      <circle cx="406" cy="50" r="22" fill="#ecfaff" />
      <g fill="#e2f6ff">
        {Array.from({ length: 42 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 163 + 49) % 540}
            cy={((i * i * 11 + i * 17) % 65) + 6}
            r={i % 5 === 0 ? 1.2 : 0.7}
            opacity={0.35 + (i % 6) / 10}
          />
        ))}
        <path
          className="lakeStar"
          d="M108 29l1.2 4.8 4.8 1.2-4.8 1.2-1.2 4.8-1.2-4.8-4.8-1.2 4.8-1.2zM342 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"
        />
      </g>
      <g fill="#acdfff" opacity=".48" className="lakeMist">
        <path d="M49 56q25-2 34-1l6-3h16l8-2 15 4 20 2zM360 60l21-2 13-4 9 2 7-2 20 4 44 2zM404 64l13-2 25 2z" />
      </g>
      <path
        fill="#528fdc"
        d="M0 85 81 62 111 74 157 55 210 88 228 83 263 92 286 87 310 94 362 69 380 78 431 62 502 87 540 66V114H0Z"
      />
      <path
        fill="#91c5fb"
        d="m125 68 32-13 30 19-28-12-5 5-6-4zM346 77l16-8 12 6-13-3-5 4-2-2z"
      />
      <path
        fill="#2258a5"
        d="M0 53 24 61 46 58 110 86 137 84 207 104 227 103 240 110H0ZM306 109 327 100 347 101 393 83 407 85 479 55 512 65 540 49V112Z"
      />
      <g fill="#103775">
        <path d="M0 71 116 100 163 106 181 111H0ZM368 111l37-9 68-7 67-28v44Z" />
        <use href="#grove" transform="translate(20 98) scale(1 .55)" />
        <use href="#grove" transform="translate(489 101) scale(-.84 .47)" />
      </g>
      <path d="M0 110H540V174H0Z" fill="url(#lake)" />
      <g stroke="#c1efff" strokeLinecap="round" fill="none">
        <path
          opacity=".6"
          d="M379 111h53m-40 3h26m-36 3h46m-50 4h16m5 0h32m-41 4h29m10 0h11m-65 5h31m5 0h17m-31 6h32m-53 7h30m-21 7h41"
        />
        <path
          opacity=".4"
          className="lakeMist"
          d="M44 120h44m10-3h21m27 2h30m-65 10h34m10 7h19m-54 15h79m-24 6h35m62 1h25m-39-11h51m25-24h27m-9 22h28m63-29h29m-19 18h23m-115 30h43"
        />
      </g>
      <g fill="#081f4d">
        <use href="#grove" transform="translate(-29 108) scale(1.34 1.45)" />
        <use href="#grove" transform="translate(566 113) scale(-1.16 1.75)" />
        <path d="M0 94 68 105 93 106 123 113H0ZM428 115l38-9 47-3 27-9v21Z" />
      </g>
      <g fill="#05215b" opacity=".52">
        <path d="M0 114h116l-45 5 7 5-52 7 19 4-45 8ZM540 115h-98l49 7-9 4 58 9ZM160 133q27 19 83 2z" />
      </g>
      <g className="lakeBoat">
        <path
          d="M205 118Q245 4 322 51"
          fill="none"
          stroke="#092052"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M218 88Q259 16 322 51"
          fill="none"
          stroke="#caeeff"
          strokeWidth="1.6"
        />
        <circle
          cx="211"
          cy="109"
          r="6"
          fill="#102b64"
          stroke="#caeeff"
          strokeWidth="2"
        />
        <path
          d="M159 116Q215 121 254 110L238 131Q207 136 170 131Z"
          fill="#071d4c"
        />
        <path
          d="M159 116Q215 121 254 110"
          stroke="white"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M164 121Q206 126 247 117L244 121Q204 129 167 125Z"
          fill="#3275da"
        />
        <g className="lakeLine" fill="none" stroke="#effcff" strokeWidth="1.6">
          <path d="M322 51V90" />
          <path d="M315 99v-5q0-3 3-3h8q3 0 3 3v5" strokeWidth="3.2" />
          <rect
            x="302"
            y="97"
            width="40"
            height="27"
            rx="5"
            fill="url(#catch)"
          />
          <path d="M302 106q20 10 40 0" stroke="#3677ce" strokeWidth="2" />
          <rect
            x="319"
            y="107"
            width="6"
            height="8"
            rx="1.5"
            fill="#2462be"
            stroke="none"
          />
        </g>
      </g>
      <g fill="none" stroke="#acebff">
        <ellipse className="lakeRipple" cx="322" cy="133" rx="38" ry="5" />
        <ellipse
          className="lakeRipple second"
          cx="322"
          cy="133"
          rx="38"
          ry="5"
        />
        <path d="M152 132h22m-9 2h45m6-1h30m-15-2h10" />
      </g>
      <path
        d="M0 145q50-4 88 15l39 5 26 9H0ZM540 139l-36 9-27 4-41 16-39 6h143Z"
        fill="#061a42"
      />
    </svg>
  );
});
