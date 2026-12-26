// Generated from popup.html and popup.css.
function createBreakoutLayout(root) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync("*{box-sizing:border-box}\n/* Keep the same animated image mounted. The gaps between kettles are at x=94 and 134. */\n.shelf { width:174px; margin:15px auto 20px; border-bottom:2px solid #161616 }\n#kettles { margin:auto; width:134px; height:94px; overflow:hidden }\n#kettles img { display:block; width:174px; height:94px; max-width:none; image-rendering:pixelated; transform:translateX(-1px) }\n#kettles[data-level=\"1\"] { width:94px }\n#kettles[data-level=\"3\"] { width:174px }\n@media (prefers-reduced-motion:no-preference) { #kettles { transition:width .18s ease-out } }\n\n:host {\n  all:initial !important;\n  position:fixed !important; z-index:2147483647 !important; display:block !important;\n  width:min(364px,100vw - 24px) !important; max-height:calc(100vh - 24px) !important;\n  overflow:auto !important; overscroll-behavior:contain !important; border-radius:16px !important;\n  box-shadow:0 0 0 1px #00000012,0 8px 36px #0002,0 2px 6px #0001 !important;\n}\n:host { left:var(--ovice-panel-x,12px) !important; top:var(--ovice-panel-y,12px) !important }\n\n[hidden] { display:none!important }\nbody { width:min(364px,100%);margin:auto }\nbutton,input,summary { font:inherit; color:inherit; cursor:pointer; border:none; background:transparent; padding:0; border-radius:0 }\n:focus-visible {outline:2px solid #3461eb;outline-offset:2px}\nbutton:disabled {opacity:.35;cursor:default}\n#setup {display:flex;flex-direction:column}\n.shelf {margin:22px auto 23px}\n.settings,.numbers,.value,.row {display:flex;align-items:center;justify-content:space-between}\n.settings {gap:8px 12px;flex-wrap:wrap}\n.setting {flex:1 0 auto}\n.setting:first-child {flex-grow:.85}\n.numbers {gap:3px;justify-content:space-between}\n.numbers button {flex:none;width:26px;height:36px;border-radius:30px;font:300 21px/1 Arial}\n.value {font-size:14px;align-items:baseline;gap:4px;white-space:nowrap}\n.value label {cursor:text}\ninput {color:#1a1a1a;font:500 27px/1.3 Mulish,-apple-system,system-ui,\"Segoe UI\",Helvetica,Arial,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;font-variant-numeric:tabular-nums;width:1.12ch;text-align:center;cursor:text;appearance:textfield}\ninput[data-digits=\"2\"]{width:2.12ch}\ninput[data-digits=\"3\"]{width:3.12ch}\ninput[data-digits=\"4\"]{width:4.12ch}\ninput::-webkit-inner-spin-button,input::-webkit-outer-spin-button {-webkit-appearance:none;margin:0}\n#fallback {margin-top:12px;font-size:13px}\n#fallback label {display:block;margin:8px 0 4px}\ntextarea {width:100%;min-height:55px;max-height:96px;resize:vertical;font:inherit}\n#manualButton {border:1px solid;padding:6px 12px}\n:host([data-collapsed]) {display:none!important}\n@media(prefers-reduced-motion:no-preference){.reveal{animation:reveal .25s ease-out}@keyframes reveal{from{opacity:.35;transform:translateY(4px)}to{opacity:1;transform:none}}}\nmain{position:relative;padding:17px 18px 15px;background:white;color:#202228;font:15px/1.55 -apple-system,BlinkMacSystemFont,\"Segoe UI\",system-ui,\"PingFang SC\",sans-serif;direction:ltr;font-variant-numeric:tabular-nums}\n#heading,#toolbar,#lastOption,#transport,#remaining,.bottom,#edit,.row button,nav{display:flex;align-items:center}\n#heading{gap:6px;min-height:29px;padding-right:29px;white-space:nowrap;touch-action:none;cursor:grab;user-select:none}\n#heading:active{cursor:grabbing}\n#back,#closePanel{width:27px;height:27px;border-radius:6px;color:#747784;font:20px/1 Arial}\n#closePanel{position:absolute;top:18px;right:10px}\n#back{margin-left:-6px}\n#back:hover,#closePanel:hover,.row button:enabled:hover,.numbers button:enabled:hover{background:#f1f2f5;color:#202127}\n#roundState{font-size:17px;letter-spacing:-.4px;font-weight:650}\n#modeText{font-size:12px;color:#696e78}\n#roundState[data-tone=run]+span{color:#147453}\n#transport{margin-left:auto;flex:none;border-radius:8px;background:#f4f5f7;padding:1px;cursor:default;box-shadow:inset 0 0 0 1px #16192906}\n#transport button{position:relative;display:grid;place-items:center;width:30px;height:27px;border-radius:7px;transition:color .14s,background .14s}\n#transport button:disabled{color:#bdc2cc;opacity:1}\n#quick{color:#525bcc}\n#quick:enabled:is(:hover,:focus-visible){background:#dfe3ff;color:#3743bb}\n#endSession{color:#ca4a41}\n#endSession:enabled:is(:hover,:focus-visible){color:#b72e24;background:#fce3df}\n#transport button:active svg{transform:scale(.88)}\n#transport button::after{content:attr(data-tip);position:absolute;z-index:3;top:calc(100% + 6px);left:50%;transform:translateX(-50%);background:#25262d;color:white;font:450 12px/1.4 system-ui;padding:5px 9px;border-radius:6px;pointer-events:none;opacity:0;transition:opacity .14s}\n#transport button:is(:hover,:focus-visible)::after{opacity:1;transition-delay:.25s}\n#owner{padding:0 2px 0 6px;font-size:11px;color:#60636c}\n#remaining{gap:6px;justify-content:center;font-size:13px;font-weight:500;color:#292f37;line-height:16px;width:71px;min-width:max-content;padding:0 4px;margin-left:1px;border-left:1px solid #dedfe5}\n#remaining:before{content:'';width:6px;height:6px;background:#269764;border-radius:50%}\n#remaining[data-tone=idle]{color:#818594}\n#remaining[data-tone=idle]:before{background:#a8acb3}\n#remaining:is([data-tone=soon],[data-tone=due]){color:#a8520d}\n#remaining:is([data-tone=soon],[data-tone=due]):before{background:#df7c20;animation:pulse 1.6s ease-in-out infinite}\n@keyframes pulse{50%{opacity:.5;box-shadow:0 0 0 3px #e68a2c22}}\n.shelf{margin:0 auto 21px}\n.kettle-credit a{color:inherit;text-decoration:none;text-underline-offset:2px}\n.kettle-credit a:is(:hover,:focus-visible){color:#515968;text-decoration:underline}\n.kettle-credit{display:block;text-align:center;color:#777e89;font:400 11px/16px -apple-system,system-ui,\"PingFang SC\",sans-serif;margin:6px 0 0}\n#more[hidden]+.kettle-credit{display:none}\n#toolbar{margin:6px 0 11px;justify-content:space-between;border-bottom:1px solid #e6e7eb;padding-bottom:10px;gap:4px;flex-wrap:wrap}\n#edit,#lastOption,#lastTag{gap:6px;font-size:13px;color:#545965;min-height:30px}\n#edit{margin-left:-6px;padding:3px 6px;border-radius:5px}\n#edit:enabled:hover,nav a:hover,nav button:hover{color:#444dbd;background:#f0f1fc}\n#edit:disabled{opacity:1}\n#lastOption{cursor:pointer}\n#last{width:14px;height:14px;margin:0;appearance:auto;accent-color:#545fc6;cursor:pointer}\n#lastTag,#lastOption[data-on=yes]{color:#404ba5}\n.message{max-height:min(39vh,244px);overflow:auto;scrollbar-width:thin;overscroll-behavior:contain;white-space:pre-wrap;overflow-wrap:anywhere;font:400 14px/1.58 -apple-system,system-ui,\"PingFang SC\",sans-serif;user-select:text;color:#202124;margin:3px 0 15px}\n#audience{color:#1767c0;background:#edf4fe;border-radius:3px}\n.row{border-top:1px solid #e6e7eb;gap:5px;flex-wrap:wrap;padding:9px 0 8px}\n.row strong{font-size:12px;color:#696d78;font-weight:400;margin-right:auto}\n.row button{font-size:12.5px;font-weight:500;gap:5px;padding:0 6px;min-height:29px;color:#4a4e59;border-radius:6px}\n#copyButton{margin-right:-6px}\n.bottom{gap:8px}\n#groupButton,#chatButton,#nextButton,#endText{width:100%;min-height:40px;border-radius:8px;font-size:14px;font-weight:550;background:#292c34;color:white;box-shadow:0 1px 2px #10182812}\n#groupButton{margin-top:18px}\n#nextButton{flex:1}\n#endText{width:33%;border:1px solid #dcdfe4;background:white;color:#454952}\n#nextButton[hidden]+#endText{width:100%}\n#endText:enabled:hover{color:#b72e24;background:#fff5f3;border-color:#f6c9c3}\n#chatButton{background:#535eca}\n#chatButton[data-confirm=yes]{background:#15734e}\n:is(#groupButton,#chatButton,#nextButton):enabled:hover{filter:brightness(.92)}\n#status,#accessNote{text-align:center;margin:8px 0 0;font-size:12px;color:#6d707b;line-height:17px}\n#status:empty{display:none}\nnav{justify-content:center;gap:2px;color:#a1a5b1;margin:8px 0 -5px;font-size:12px}\nnav a,nav button{padding:5px 6px;color:#696d78;text-decoration:none;border-radius:5px}\n@media(max-width:385px){main{padding-inline:12px}#heading{gap:4px;padding-right:24px}#roundState{font-size:15px}#modeText{font-size:11px}#transport button{width:25px}#remaining{width:62px;font-size:12px}#edit,#lastOption,#lastTag,.row button{font-size:12px}.settings{column-gap:6px}.numbers button{width:24px}.value{gap:2px;font-size:12px}}\n@media(max-width:350px){#modeText{display:none}.row{gap:1px}#chatButton{font-size:13px}}\n@media(prefers-reduced-motion:reduce){#remaining:before{animation:none!important}}\n");
  root.adoptedStyleSheets = [sheet];
  function render([tag, attrs, children]) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, key === 'src' || (key === 'href' && value !== 'https://quaily.com/yzhu1015') ? chrome.runtime.getURL(value) : value ?? '');
    }
    for (const child of children) el.append(typeof child === 'string' ? child : render(child));
    return el;
  }
  root.append(render([
  "main",
  {
    "role": "dialog",
    "aria-label": "ovice breakout",
    "lang": "zh-CN"
  },
  [
    [
      "header",
      {
        "id": "heading"
      },
      [
        [
          "button",
          {
            "id": "back",
            "hidden": null,
            "type": "button",
            "aria-label": "返回，不保存",
            "title": "返回，不保存"
          },
          [
            "←"
          ]
        ],
        [
          "strong",
          {
            "id": "roundState",
            "aria-live": "polite"
          },
          []
        ],
        [
          "span",
          {
            "id": "modeText"
          },
          []
        ],
        [
          "div",
          {
            "id": "transport",
            "role": "group",
            "aria-label": "快捷操作与计时器"
          },
          [
            [
              "span",
              {
                "id": "owner",
                "hidden": null
              },
              []
            ],
            [
              "button",
              {
                "type": "button",
                "id": "quick",
                "data-tip": "一键分组并通知所有人",
                "aria-label": "一键分组并通知所有人",
                "aria-description": "分组并直接发送，通知空间所有人，不再确认。",
                "disabled": null
              },
              []
            ],
            [
              "button",
              {
                "type": "button",
                "id": "endSession",
                "data-tip": "结束分组",
                "aria-label": "结束分组",
                "disabled": null
              },
              []
            ],
            [
              "span",
              {
                "id": "remaining",
                "role": "timer"
              },
              []
            ]
          ]
        ]
      ]
    ],
    [
      "button",
      {
        "type": "button",
        "id": "closePanel",
        "aria-label": "收起浮窗",
        "title": "收起 (Esc)"
      },
      [
        "×"
      ]
    ],
    [
      "div",
      {
        "id": "toolbar",
        "hidden": null
      },
      [
        [
          "button",
          {
            "id": "edit",
            "type": "button",
            "title": "分组设置"
          },
          []
        ],
        [
          "label",
          {
            "id": "lastOption"
          },
          [
            [
              "input",
              {
                "type": "checkbox",
                "autocomplete": "off",
                "id": "last"
              },
              []
            ],
            "最后一轮"
          ]
        ],
        [
          "span",
          {
            "id": "lastTag",
            "hidden": null
          },
          [
            "最后一轮"
          ]
        ]
      ]
    ],
    [
      "div",
      {
        "id": "setup"
      },
      [
        [
          "div",
          {
            "class": "shelf",
            "aria-hidden": "true"
          },
          [
            [
              "div",
              {
                "id": "kettles",
                "data-level": "2"
              },
              [
                [
                  "img",
                  {
                    "alt": "",
                    "src": "round.gif",
                    "width": "174",
                    "height": "94",
                    "draggable": "false"
                  },
                  []
                ]
              ]
            ]
          ]
        ],
        [
          "div",
          {
            "class": "settings",
            "id": "params"
          },
          [
            [
              "div",
              {
                "class": "setting"
              },
              [
                [
                  "div",
                  {
                    "class": "numbers"
                  },
                  [
                    [
                      "button",
                      {
                        "id": "lessPeople",
                        "type": "button",
                        "aria-label": "减少人数",
                        "aria-controls": "groupSizeInput"
                      },
                      [
                        "−"
                      ]
                    ],
                    [
                      "div",
                      {
                        "class": "value"
                      },
                      [
                        [
                          "label",
                          {
                            "for": "groupSizeInput"
                          },
                          [
                            "每组"
                          ]
                        ],
                        [
                          "input",
                          {
                            "type": "number",
                            "id": "groupSizeInput",
                            "aria-label": "每组人数",
                            "min": "1",
                            "step": "1",
                            "value": "3",
                            "required": null
                          },
                          []
                        ],
                        [
                          "span",
                          {
                            "aria-hidden": "true"
                          },
                          [
                            "人"
                          ]
                        ]
                      ]
                    ],
                    [
                      "button",
                      {
                        "id": "morePeople",
                        "type": "button",
                        "aria-label": "增加人数",
                        "aria-controls": "groupSizeInput"
                      },
                      [
                        "+"
                      ]
                    ]
                  ]
                ]
              ]
            ],
            [
              "div",
              {
                "class": "setting"
              },
              [
                [
                  "div",
                  {
                    "class": "numbers"
                  },
                  [
                    [
                      "button",
                      {
                        "id": "lessMinutes",
                        "type": "button",
                        "aria-label": "减少分钟",
                        "aria-controls": "minutesInput"
                      },
                      [
                        "−"
                      ]
                    ],
                    [
                      "div",
                      {
                        "class": "value"
                      },
                      [
                        [
                          "label",
                          {
                            "for": "minutesInput"
                          },
                          [
                            "每轮"
                          ]
                        ],
                        [
                          "input",
                          {
                            "type": "number",
                            "id": "minutesInput",
                            "aria-label": "每轮时长（分钟）",
                            "min": "1",
                            "max": "1440",
                            "step": "1",
                            "value": "15",
                            "required": null
                          },
                          []
                        ],
                        [
                          "span",
                          {
                            "aria-hidden": "true"
                          },
                          [
                            "分钟"
                          ]
                        ]
                      ]
                    ],
                    [
                      "button",
                      {
                        "id": "moreMinutes",
                        "type": "button",
                        "aria-label": "增加分钟",
                        "aria-controls": "minutesInput"
                      },
                      [
                        "+"
                      ]
                    ]
                  ]
                ]
              ]
            ]
          ]
        ]
      ]
    ],
    [
      "button",
      {
        "type": "button",
        "id": "groupButton"
      },
      [
        "开始分组"
      ]
    ],
    [
      "p",
      {
        "id": "accessNote",
        "hidden": null
      },
      []
    ],
    [
      "details",
      {
        "id": "fallback",
        "hidden": null
      },
      [
        [
          "summary",
          {},
          [
            "手动输入名单"
          ]
        ],
        [
          "label",
          {
            "for": "namesInput"
          },
          [
            "每行输入一个显示名"
          ]
        ],
        [
          "textarea",
          {
            "id": "namesInput",
            "rows": "3",
            "autocomplete": "off",
            "spellcheck": "false",
            "autocorrect": "off",
            "placeholder": "小林\n阿青\nMia"
          },
          []
        ],
        [
          "button",
          {
            "type": "button",
            "id": "manualButton"
          },
          [
            "按输入名单分组"
          ]
        ]
      ]
    ],
    [
      "section",
      {
        "id": "resultRow",
        "aria-label": "分组结果",
        "hidden": null
      },
      [
        [
          "div",
          {
            "class": "message",
            "tabindex": "0",
            "aria-label": "消息全文"
          },
          [
            [
              "span",
              {
                "id": "audience",
                "hidden": null
              },
              [
                "@all "
              ]
            ],
            [
              "span",
              {
                "id": "result",
                "hidden": null
              },
              []
            ]
          ]
        ],
        [
          "div",
          {
            "class": "row"
          },
          [
            [
              "strong",
              {
                "id": "summary",
                "aria-live": "polite"
              },
              []
            ],
            [
              "button",
              {
                "type": "button",
                "id": "remix"
              },
              [
                "换一换"
              ]
            ],
            [
              "button",
              {
                "type": "button",
                "id": "cancelDraft",
                "hidden": null
              },
              [
                "取消草稿"
              ]
            ],
            [
              "button",
              {
                "type": "button",
                "id": "sendCopy",
                "hidden": null
              },
              [
                "发到聊天框"
              ]
            ],
            [
              "button",
              {
                "type": "button",
                "id": "copyButton",
                "disabled": null
              },
              [
                "复制结果"
              ]
            ]
          ]
        ],
        [
          "button",
          {
            "type": "button",
            "id": "chatButton",
            "hidden": null
          },
          [
            "发送结果到聊天框并 at 所有人"
          ]
        ],
        [
          "div",
          {
            "class": "bottom"
          },
          [
            [
              "button",
              {
                "type": "button",
                "id": "nextButton",
                "hidden": null
              },
              [
                "开始下一轮"
              ]
            ],
            [
              "button",
              {
                "type": "button",
                "id": "endText",
                "hidden": null
              },
              [
                "结束分组"
              ]
            ]
          ]
        ]
      ]
    ],
    [
      "p",
      {
        "role": "status",
        "id": "status"
      },
      []
    ],
    [
      "nav",
      {
        "id": "more",
        "aria-label": "帮助与隐私"
      },
      [
        [
          "a",
          {
            "href": "guide.html",
            "target": "_blank",
            "rel": "noopener noreferrer"
          },
          [
            "使用指南"
          ]
        ],
        " ·\n      ",
        [
          "a",
          {
            "href": "privacy.html",
            "target": "_blank",
            "rel": "noopener noreferrer"
          },
          [
            "隐私政策"
          ]
        ],
        [
          "button",
          {
            "type": "button",
            "id": "demoButton"
          },
          [
            "试用示例"
          ]
        ]
      ]
    ],
    [
      "small",
      {
        "class": "kettle-credit"
      },
      [
        "感谢",
        [
          "a",
          {
            "href": "https://quaily.com/yzhu1015",
            "target": "_blank",
            "rel": "noopener noreferrer"
          },
          [
            "乔尔事务所"
          ]
        ],
        "绘制水壶插画"
      ]
    ]
  ]
]));
}
