// One 1200 × 550 foreground. The two sticks, props and pigeons share the ledge's baseline.
export function Scene() {
  return (
    <>
      <img
        className="city"
        src="/twig/brooklyn.webp"
        alt=""
        fetchPriority="high"
        draggable="false"
      />
      <div className="dawn" />
      <div className="sunset" />
      <svg
        className="lights"
        viewBox="0 0 1024 576"
        preserveAspectRatio="none"
        aria-hidden="true"
        fill="#ffe29a"
      >
        <path
          d="M45 408 63 419V454L45 444Z M3 382 16 390V417L3 412Z M106 417 122 424V455L106 449Z M145 440 158 445V473L145 469Z M930 429 948 420V457L930 465Z M979 388 1001 376V416L979 427Z"
          opacity=".23"
        />
      </svg>
      <svg className="gulls" viewBox="0 0 1920 185" aria-hidden="true" fill="currentColor">
        <path d="M364 63q17 -3 30 12q9 -10 29 -7q-18 1 -29 17q-12 -16 -30 -22Z M313 93q19 1 23 9q10 -10 22 -8q-13 4 -21 16q-10 -12 -24 -17Z M411 112q13 -1 21 6q7 -6 18 -6q-10 3 -18 13q-9 -10 -21 -13Z M1589 31q-20 1 -34 17q-12 -12 -34 -8q23 4 34 17q17 -18 34 -26Z M1620 54q-14 2 -23 14q-8 -6 -20 -7q13 5 21 14q9 -14 22 -21Z" />
      </svg>
      <img className="sill" src="/twig/ledge.svg" alt="" draggable="false" />
      <svg
        className="perch"
        role="img"
        aria-label="Twig and a friend share a two-stick nest on a New York rooftop with a deli coffee cup, MetroCard, subway token and Coney Island ticket."
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1200 550"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <defs>
          <pattern id="twig-greek" width="22" height="14" patternUnits="userSpaceOnUse">
            <path
              d="M0 2H18V11H6V6H12 M22 2V12 M0 2V12"
              stroke="#fff8e4"
              strokeWidth="3"
              fill="none"
            />
          </pattern>

          <linearGradient id="twig-enamel">
            <stop stopColor="#185b90" />
            <stop offset=".43" stopColor="#3d95cd" />
            <stop offset="1" stopColor="#216aaa" />
          </linearGradient>
          <linearGradient id="twig-brass" x2=".4" y2="1">
            <stop stopColor="#ffdf80" />
            <stop offset=".64" stopColor="#ffba49" />
            <stop offset="1" stopColor="#ed9b3b" />
          </linearGradient>
          <clipPath id="twig-paperclip">
            <path d="M5 12Q4 4 14 4H193Q201 4 201 12V116Q201 125 193 125H13Q5 125 5 116V42L13 33 5 23Z" />
          </clipPath>
        </defs>
        <g fill="#823e43" opacity=".29">
          <ellipse cx="591" cy="447" rx="419" ry="30" />
          <ellipse cx="168" cy="461" rx="88" ry="13" />
          <ellipse cx="934" cy="470" rx="152" ry="13" />
        </g>
        <g fill="none" stroke="#58302b" strokeWidth="13">
          <path d="M193 471L246 459 405 452 511 447 623 434 811 422 1001 405 M266 458L233 437 M840 418L885 399 M964 410L987 421" />
          <path
            d="M195 469L262 456 509 444 810 419 1000 402M843 414L882 398"
            strokeWidth="4.5"
            stroke="#ba7b46"
          />
        </g>
        <g className="rider-shadow">
          <ellipse cx="868" cy="433" rx="165" ry="18" opacity=".33" fill="#71393b" />
        </g>
        <g className="home-shadow">
          <ellipse cx="395" cy="441" rx="170" ry="20" opacity=".4" fill="#71393b" />
        </g>
        <g className="scoot">
          <g className="bob">
            <g transform="translate(130 119) scale(1.09)">
              <g
                className="twig"
                stroke="#211f26"
                strokeWidth="5.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <g className="tail">
                  <path
                    fill="#49485c"
                    d="M131 179 Q93 199 24 170 C10 165 6 183 22 196 C10 201 20 217 34 220 C32 233 72 245 102 245 L140 239 Z"
                  />
                  <path
                    fill="none"
                    strokeWidth="4"
                    d="M22 196 Q42 207 68 208 M34 220 Q51 225 65 225"
                  />
                </g>
                <path
                  fill="#aea9ce"
                  d="M80 205 Q77 131 171 105 Q220 98 232 61 C237 33 250 20 277 20 C305 19 320 36 319 60 Q311 84 322 99 C362 135 373 177 366 213 C357 257 306 283 234 285 C163 289 85 275 80 205Z"
                />
                <path
                  fill="#8886af"
                  stroke="none"
                  d="M90 218 Q107 258 196 267 C298 275 345 256 363 209 Q358 262 270 280 C182 288 104 276 90 218Z"
                />
                <path
                  fill="#7859aa"
                  stroke="none"
                  d="M204 98 Q221 88 233 61 L315 68 Q312 96 346 131 Q283 164 204 98Z"
                />
                <path
                  fill="#14a48b"
                  stroke="none"
                  d="M220 83 Q233 67 236 48 L315 51 Q310 81 325 105 L332 116 C311 127 266 123 220 83Z"
                />
                <path
                  fill="#4b4b64"
                  stroke="none"
                  d="M232 66 C239 31 254 22 278 22 C303 21 319 40 316 59 Q312 74 315 87 Q274 91 232 66Z"
                />
                <path
                  fill="none"
                  d="M171 105 Q220 98 232 61 C237 33 250 20 277 20 C305 19 320 36 319 60 Q311 84 322 99 C362 135 373 177 366 213"
                />
                <path
                  fill="none"
                  strokeWidth="4.2"
                  d="M234 65 Q266 90 314 87 M221 82 Q257 125 309 121"
                />
                <g className="eye">
                  <circle cx="287" cy="49" r="14.3" fill="#ffb629" strokeWidth="4.3" />
                  <circle className="stare" cx="289" cy="49" r="5.5" fill="#211f26" stroke="none" />
                </g>
                <g className="beak">
                  <path fill="#24222c" d="M313 60 Q334 59 343 75 Q328 72 316 73 L306 65Z" />
                  <path fill="#fffaf0" strokeWidth="4" d="M304 62 Q313 42 326 57 Q319 67 304 62Z" />
                </g>
                <g className="wing">
                  <path
                    fill="#cccdeb"
                    d="M51 213 C90 195 84 167 125 128 Q161 96 206 105 C263 117 273 195 227 227 C188 254 84 252 51 228 Q44 221 51 213Z"
                  />
                  <path
                    fill="#4b4b64"
                    d="M51 213 Q76 201 88 177 Q95 219 128 244 Q80 244 51 228 Q44 221 51 213Z"
                  />
                  <path
                    fill="#211f26"
                    stroke="none"
                    d="M104 152 Q110 143 120 136 C118 180 136 218 175 245 L149 245 Q103 205 104 152Z M135 125 Q144 118 154 115 C147 165 170 214 207 237 Q196 242 184 242 C154 219 129 174 135 125Z"
                  />
                  <path fill="none" strokeWidth="4" d="M204 155 q9 12 17 0 M186 172 q8 12 17 1" />
                </g>
                <path
                  fill="none"
                  strokeWidth="4.9"
                  d="M272 24 Q264 10 254 12 M278 22 Q278 13 285 9"
                />
                <path
                  fill="#f34a2d"
                  strokeWidth="4.1"
                  d="M289 279 Q299 270 308 281 Q308 288 302 289 Q300 297 294 292 Q285 295 285 285Z"
                />
                <path
                  fill="#f34a2d"
                  strokeWidth="4.1"
                  d="M244 284 Q253 275 262 284 Q265 291 259 293 Q255 300 249 295 Q240 298 240 291Z"
                />
              </g>
            </g>
          </g>
        </g>
        <g className="twigarrive">
          <g className="delivery">
            <g fill="none" stroke="#532b29" strokeWidth="11.5">
              <path d="M442 416L493 424 612 436 714 450 786 467 877 484 M496 424L468 401 M817 473L869 464" />
              <path
                d="M443 414L494 422 713 448 877 482 M816 472L862 463 M494 422L469 401"
                stroke="#bf7e44"
                strokeWidth="4.3"
              />
            </g>
          </g>
        </g>
        <g className="arrival">
          <g className="hello">
            <g transform="translate(1054 143) scale(-.99 .99)">
              <g
                className="twig"
                stroke="#211f26"
                strokeWidth="5.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <g className="tail">
                  <path
                    fill="#49485c"
                    d="M131 179 Q93 199 24 170 C10 165 6 183 22 196 C10 201 20 217 34 220 C32 233 72 245 102 245 L140 239 Z"
                  />
                  <path
                    fill="none"
                    strokeWidth="4"
                    d="M22 196 Q42 207 68 208 M34 220 Q51 225 65 225"
                  />
                </g>
                <path
                  fill="#adc4d1"
                  d="M80 205 Q77 131 171 105 Q220 98 232 61 C237 33 250 20 277 20 C305 19 320 36 319 60 Q311 84 322 99 C362 135 373 177 366 213 C357 257 306 283 234 285 C163 289 85 275 80 205Z"
                />
                <path
                  fill="#7994a5"
                  stroke="none"
                  d="M90 218 Q107 258 196 267 C298 275 345 256 363 209 Q358 262 270 280 C182 288 104 276 90 218Z"
                />
                <path
                  fill="#14a48b"
                  stroke="none"
                  d="M204 98 Q221 88 233 61 L315 68 Q312 96 346 131 Q283 164 204 98Z"
                />
                <path
                  fill="#7859aa"
                  stroke="none"
                  d="M220 83 Q233 67 236 48 L315 51 Q310 81 325 105 L332 116 C311 127 266 123 220 83Z"
                />
                <path
                  fill="#38495e"
                  stroke="none"
                  d="M232 66 C239 31 254 22 278 22 C303 21 319 40 316 59 Q312 74 315 87 Q274 91 232 66Z"
                />
                <path
                  fill="none"
                  d="M171 105 Q220 98 232 61 C237 33 250 20 277 20 C305 19 320 36 319 60 Q311 84 322 99 C362 135 373 177 366 213"
                />
                <path
                  fill="none"
                  strokeWidth="4.2"
                  d="M234 65 Q266 90 314 87 M221 82 Q257 125 309 121"
                />
                <g className="eye">
                  <circle cx="287" cy="49" r="14.3" fill="#ffb629" strokeWidth="4.3" />
                  <circle className="stare" cx="289" cy="49" r="5.5" fill="#211f26" stroke="none" />
                </g>
                <g className="beak">
                  <path fill="#24222c" d="M313 60 Q334 59 343 75 Q328 72 316 73 L306 65Z" />
                  <path fill="#fffaf0" strokeWidth="4" d="M304 62 Q313 42 326 57 Q319 67 304 62Z" />
                </g>
                <g className="wing">
                  <path
                    fill="#cfdfdf"
                    d="M51 213 C90 195 84 167 125 128 Q161 96 206 105 C263 117 273 195 227 227 C188 254 84 252 51 228 Q44 221 51 213Z"
                  />
                  <path
                    fill="#38495e"
                    d="M51 213 Q76 201 88 177 Q95 219 128 244 Q80 244 51 228 Q44 221 51 213Z"
                  />
                  <path
                    fill="#211f26"
                    stroke="none"
                    d="M104 152 Q110 143 120 136 C118 180 136 218 175 245 L149 245 Q103 205 104 152Z M135 125 Q144 118 154 115 C147 165 170 214 207 237 Q196 242 184 242 C154 219 129 174 135 125Z"
                  />
                  <path fill="none" strokeWidth="4" d="M204 155 q9 12 17 0 M186 172 q8 12 17 1" />
                </g>
                <path fill="none" strokeWidth="4.9" d="M272 23 Q266 14 252 20" />
                <path
                  fill="#f34a2d"
                  strokeWidth="4.1"
                  d="M289 279 Q299 270 308 281 Q308 288 302 289 Q300 297 294 292 Q285 295 285 285Z"
                />
                <path
                  fill="#f34a2d"
                  strokeWidth="4.1"
                  d="M244 284 Q253 275 262 284 Q265 291 259 293 Q255 300 249 295 Q240 298 240 291Z"
                />
              </g>
            </g>
          </g>
        </g>
        <g transform="translate(202 459) rotate(-10) scale(.83)">
          <g className="cup-rock">
            <g id="twig-coffee" stroke="#2f2534" strokeWidth="4.5">
              <g className="steam" fill="none" stroke="#fffdf2" strokeWidth="7" opacity=".87">
                <path d="M-21 -170C-48 -196 8 -209 -13 -238" />
                <path d="M7 -183C-10 -201 26 -205 16 -226" strokeWidth="5" />
              </g>
              <path d="M-69 -151L-50 -5Q-5 14 50 -5L69 -151Z" fill="url(#twig-enamel)" />
              <path
                d="M-63 -125Q-41 -116 63 -125 M-61 -103Q-25 -94 61 -103 M-51 -33Q-16 -25 51 -33 M-50 -13Q-14 -4 50 -13"
                fill="none"
                stroke="#fff7e7"
                strokeWidth="3"
              />
              <path
                transform="translate(-61 -120) scale(.927 .96)"
                d="M1 0H132L130 14H3Z"
                stroke="none"
                fill="url(#twig-greek)"
              />
              <path
                transform="translate(-49 -28) scale(.736 .92)"
                d="M0 0H134L132 14H2Z"
                stroke="none"
                fill="url(#twig-greek)"
              />
              <path
                d="M-67 -151L-49 -6Q-32 1 -20 1L-35 -149Z"
                fill="#083656"
                opacity=".19"
                stroke="none"
              />
              <path
                d="M-72 -141Q-2 -135 72 -141L75 -154 66 -158 61 -172Q-5 -181 -62 -172L-66 -158 -75 -154Z"
                fill="#fff6e1"
              />
              <path
                d="M-65 -157Q-5 -153 66 -158M-68 -146Q-4 -142 68 -146"
                fill="none"
                strokeWidth="2.8"
                stroke="#6a5651"
              />
              <path d="M-35 -166L-14 -166" strokeWidth="5" />
              <g
                fill="#fff9e6"
                stroke="none"
                fontFamily="Georgia,serif"
                fontWeight="bold"
                textAnchor="middle"
              >
                <text y="-79" fontSize="16" textLength="75" lengthAdjust="spacingAndGlyphs">
                  WE ARE
                </text>
                <text y="-60" fontSize="22" textLength="87" lengthAdjust="spacingAndGlyphs">
                  HAPPY
                </text>
                <text y="-43" fontSize="12" textLength="85" lengthAdjust="spacingAndGlyphs">
                  TO SERVE YOU
                </text>
              </g>
            </g>
          </g>
        </g>
        <g transform="translate(852 420) rotate(5) scale(.91)">
          <g className="stub">
            <g id="twig-coney" stroke="#432138" strokeWidth="4">
              <path d="M4 3H225V29C205 28 205 54 225 53V80H4V53C22 53 22 29 4 29Z" fill="#ec765f" />
              <path d="M15 12H177V70H15V54M15 28V12" fill="#ffb394" strokeWidth="2" />
              <path d="M188 4V80" strokeWidth="2.75" strokeDasharray="4 6" />
              <g strokeWidth="2.3" fill="none">
                <circle cx="46" cy="36" r="19" />
                <path d="M32 65 46 34 60 65M46 17v21m-16-12 32 20m0-20L30 46M26 65H66" />
              </g>
              <g fill="#472135" stroke="none">
                <circle cx="46" cy="18" r="3" />
                <circle cx="63" cy="26" r="3" />
                <circle cx="63" cy="46" r="3" />
                <circle cx="29" cy="26" r="3" />
                <circle cx="29" cy="46" r="3" />
                <g textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="900">
                  <text
                    x="121"
                    y="39"
                    fontSize="24"
                    textLength="91"
                    lengthAdjust="spacingAndGlyphs"
                  >
                    CONEY
                  </text>
                  <text
                    x="121"
                    y="62"
                    fontSize="23"
                    textLength="91"
                    lengthAdjust="spacingAndGlyphs"
                  >
                    ISLAND
                  </text>
                  <text
                    transform="translate(204 41) rotate(-90)"
                    fontSize="11"
                    textLength="59"
                    lengthAdjust="spacingAndGlyphs"
                  >
                    ADMIT 1
                  </text>
                </g>
              </g>
            </g>
          </g>
        </g>
        <g transform="translate(228 398) rotate(-9) scale(.87)">
          <g className="breeze">
            <g id="twig-farecard" stroke="#302537" strokeWidth="4.5">
              <path
                d="M5 12Q4 4 14 4H193Q201 4 201 12V116Q201 125 193 125H13Q5 125 5 116V42L13 33 5 23Z"
                fill="#ffcf35"
              />
              <g clipPath="url(#twig-paperclip)" stroke="none">
                <path d="M3 13H204V38H3Z" fill="#272539" />
                <path d="M15 25H53M68 25H161" stroke="#786567" strokeWidth="2.4" opacity=".6" />
                <path d="M6 98H202V127H6Z" fill="#f5a613" />
                <path d="M44 106h146" stroke="#ffe55b" strokeWidth="2.7" />
                <path
                  d="M188 40l-45 66h21l33-54V41M30 39 6 83v21l37-65Z"
                  fill="#fff09a"
                  opacity=".72"
                />
                <g className="shine">
                  <path d="M39 6L-20 121H-50L8 6Z M63 6L4 121H-7L52 6Z" fill="#fff" opacity=".54" />
                </g>
                <path d="M12 107l10-8v5h18v7H22v5Z" fill="#24283c" />
                <text
                  x="105"
                  y="86"
                  fill="#0a588f"
                  fontFamily="Arial,sans-serif"
                  fontSize="40"
                  fontWeight="1000"
                  fontStyle="italic"
                  textLength="176"
                  lengthAdjust="spacingAndGlyphs"
                  textAnchor="middle"
                  stroke="#0a588f"
                  strokeWidth="1.3"
                >
                  MetroCard
                </text>
              </g>
            </g>
          </g>
        </g>
        <g className="token-shadow">
          <ellipse cx="700" cy="499" rx="49" ry="8" fill="#773530" opacity=".4" />
        </g>
        <g className="roll">
          <g transform="translate(700 459) scale(.87)">
            <g className="spin">
              <g id="twig-token" stroke="#462630" strokeWidth="4.3">
                <circle r="46" cy="2" fill="#bc7539" />
                <circle r="44" cy="-2" fill="url(#twig-brass)" />
                <circle
                  r="37"
                  cy="-2"
                  fill="none"
                  stroke="#ae672c"
                  strokeWidth="2"
                  strokeDasharray="1 5"
                />
                <circle r="29" cy="-2" fill="#ffd46d" strokeWidth="2.8" stroke="#b37132" />
                <path d="M-18 -17H-7L0 -6 8 -17H19L5 1V17H-5V1Z" fill="#513531" strokeWidth="1.8" />
                <path
                  d="M-31 -21Q-21 -35 -11 -36 M12 32L23 26"
                  stroke="#fff2a8"
                  strokeWidth="4.2"
                  fill="none"
                />
              </g>
            </g>
          </g>
        </g>
        <g transform="translate(63 7) scale(1.34)">
          <g className="love" fill="#f34a2d">
            <path d="M401 149 C393 140 369 126 374 112 Q382 95 400 118 C412 86 440 104 427 121 Q424 129 401 149Z" />
            <path d="M397 95 q-6 -13 -1 -15 q6 -1 4 15Z M370 102 q-15 -7 -13 -11 q4 -6 16 8Z M430 98 q10 -17 15 -12 q3 4 -12 15Z" />
          </g>
        </g>
        <g transform="translate(93 9)">
          <g fill="#fff8d9" className="sparkle">
            <path d="M575 391 Q577 408 590 409 Q576 410 575 429 Q573 411 561 409 Q573 408 575 391Z" />
            <path d="M555 395q0 7 7 8q-7 0-7 9q-1-8-8-9q7-1 8-8Z" />
          </g>
        </g>
        <g className="coo" fill="none" stroke="#8b352c" strokeWidth="5.5">
          <path d="M719 164 l17 -30M733 179l27 -8M738 193l23 8" />
        </g>
      </svg>
    </>
  )
}
