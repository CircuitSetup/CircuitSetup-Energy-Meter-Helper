const t$2 = globalThis, e$3 = t$2.ShadowRoot && (void 0 === t$2.ShadyCSS || t$2.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, s$4 = /* @__PURE__ */ Symbol(), o$4 = /* @__PURE__ */ new WeakMap();
let n$5 = class n {
  constructor(t2, e2, o2) {
    if (this._$cssResult$ = true, o2 !== s$4) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t2, this.t = e2;
  }
  get styleSheet() {
    let t2 = this.o;
    const s2 = this.t;
    if (e$3 && void 0 === t2) {
      const e2 = void 0 !== s2 && 1 === s2.length;
      e2 && (t2 = o$4.get(s2)), void 0 === t2 && ((this.o = t2 = new CSSStyleSheet()).replaceSync(this.cssText), e2 && o$4.set(s2, t2));
    }
    return t2;
  }
  toString() {
    return this.cssText;
  }
};
const r$4 = (t2) => new n$5("string" == typeof t2 ? t2 : t2 + "", void 0, s$4), i$5 = (t2, ...e2) => {
  const o2 = 1 === t2.length ? t2[0] : e2.reduce((e3, s2, o3) => e3 + ((t3) => {
    if (true === t3._$cssResult$) return t3.cssText;
    if ("number" == typeof t3) return t3;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + t3 + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(s2) + t2[o3 + 1], t2[0]);
  return new n$5(o2, t2, s$4);
}, S$1 = (s2, o2) => {
  if (e$3) s2.adoptedStyleSheets = o2.map((t2) => t2 instanceof CSSStyleSheet ? t2 : t2.styleSheet);
  else for (const e2 of o2) {
    const o3 = document.createElement("style"), n3 = t$2.litNonce;
    void 0 !== n3 && o3.setAttribute("nonce", n3), o3.textContent = e2.cssText, s2.appendChild(o3);
  }
}, c$4 = e$3 ? (t2) => t2 : (t2) => t2 instanceof CSSStyleSheet ? ((t3) => {
  let e2 = "";
  for (const s2 of t3.cssRules) e2 += s2.cssText;
  return r$4(e2);
})(t2) : t2;
const { is: i$4, defineProperty: e$2, getOwnPropertyDescriptor: h$3, getOwnPropertyNames: r$3, getOwnPropertySymbols: o$3, getPrototypeOf: n$4 } = Object, a$1 = globalThis, c$3 = a$1.trustedTypes, l$2 = c$3 ? c$3.emptyScript : "", p$2 = a$1.reactiveElementPolyfillSupport, d$1 = (t2, s2) => t2, u$1 = { toAttribute(t2, s2) {
  switch (s2) {
    case Boolean:
      t2 = t2 ? l$2 : null;
      break;
    case Object:
    case Array:
      t2 = null == t2 ? t2 : JSON.stringify(t2);
  }
  return t2;
}, fromAttribute(t2, s2) {
  let i4 = t2;
  switch (s2) {
    case Boolean:
      i4 = null !== t2;
      break;
    case Number:
      i4 = null === t2 ? null : Number(t2);
      break;
    case Object:
    case Array:
      try {
        i4 = JSON.parse(t2);
      } catch (t3) {
        i4 = null;
      }
  }
  return i4;
} }, f$2 = (t2, s2) => !i$4(t2, s2), b$1 = { attribute: true, type: String, converter: u$1, reflect: false, useDefault: false, hasChanged: f$2 };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), a$1.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let y$1 = class y extends HTMLElement {
  static addInitializer(t2) {
    this._$Ei(), (this.l ??= []).push(t2);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(t2, s2 = b$1) {
    if (s2.state && (s2.attribute = false), this._$Ei(), this.prototype.hasOwnProperty(t2) && ((s2 = Object.create(s2)).wrapped = true), this.elementProperties.set(t2, s2), !s2.noAccessor) {
      const i4 = /* @__PURE__ */ Symbol(), h2 = this.getPropertyDescriptor(t2, i4, s2);
      void 0 !== h2 && e$2(this.prototype, t2, h2);
    }
  }
  static getPropertyDescriptor(t2, s2, i4) {
    const { get: e2, set: r2 } = h$3(this.prototype, t2) ?? { get() {
      return this[s2];
    }, set(t3) {
      this[s2] = t3;
    } };
    return { get: e2, set(s3) {
      const h2 = e2?.call(this);
      r2?.call(this, s3), this.requestUpdate(t2, h2, i4);
    }, configurable: true, enumerable: true };
  }
  static getPropertyOptions(t2) {
    return this.elementProperties.get(t2) ?? b$1;
  }
  static _$Ei() {
    if (this.hasOwnProperty(d$1("elementProperties"))) return;
    const t2 = n$4(this);
    t2.finalize(), void 0 !== t2.l && (this.l = [...t2.l]), this.elementProperties = new Map(t2.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(d$1("finalized"))) return;
    if (this.finalized = true, this._$Ei(), this.hasOwnProperty(d$1("properties"))) {
      const t3 = this.properties, s2 = [...r$3(t3), ...o$3(t3)];
      for (const i4 of s2) this.createProperty(i4, t3[i4]);
    }
    const t2 = this[Symbol.metadata];
    if (null !== t2) {
      const s2 = litPropertyMetadata.get(t2);
      if (void 0 !== s2) for (const [t3, i4] of s2) this.elementProperties.set(t3, i4);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [t3, s2] of this.elementProperties) {
      const i4 = this._$Eu(t3, s2);
      void 0 !== i4 && this._$Eh.set(i4, t3);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(s2) {
    const i4 = [];
    if (Array.isArray(s2)) {
      const e2 = new Set(s2.flat(1 / 0).reverse());
      for (const s3 of e2) i4.unshift(c$4(s3));
    } else void 0 !== s2 && i4.push(c$4(s2));
    return i4;
  }
  static _$Eu(t2, s2) {
    const i4 = s2.attribute;
    return false === i4 ? void 0 : "string" == typeof i4 ? i4 : "string" == typeof t2 ? t2.toLowerCase() : void 0;
  }
  constructor() {
    super(), this._$Ep = void 0, this.isUpdatePending = false, this.hasUpdated = false, this._$Em = null, this._$Ev();
  }
  _$Ev() {
    this._$ES = new Promise((t2) => this.enableUpdating = t2), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((t2) => t2(this));
  }
  addController(t2) {
    (this._$EO ??= /* @__PURE__ */ new Set()).add(t2), void 0 !== this.renderRoot && this.isConnected && t2.hostConnected?.();
  }
  removeController(t2) {
    this._$EO?.delete(t2);
  }
  _$E_() {
    const t2 = /* @__PURE__ */ new Map(), s2 = this.constructor.elementProperties;
    for (const i4 of s2.keys()) this.hasOwnProperty(i4) && (t2.set(i4, this[i4]), delete this[i4]);
    t2.size > 0 && (this._$Ep = t2);
  }
  createRenderRoot() {
    const t2 = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
    return S$1(t2, this.constructor.elementStyles), t2;
  }
  connectedCallback() {
    this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(true), this._$EO?.forEach((t2) => t2.hostConnected?.());
  }
  enableUpdating(t2) {
  }
  disconnectedCallback() {
    this._$EO?.forEach((t2) => t2.hostDisconnected?.());
  }
  attributeChangedCallback(t2, s2, i4) {
    this._$AK(t2, i4);
  }
  _$ET(t2, s2) {
    const i4 = this.constructor.elementProperties.get(t2), e2 = this.constructor._$Eu(t2, i4);
    if (void 0 !== e2 && true === i4.reflect) {
      const h2 = (void 0 !== i4.converter?.toAttribute ? i4.converter : u$1).toAttribute(s2, i4.type);
      this._$Em = t2, null == h2 ? this.removeAttribute(e2) : this.setAttribute(e2, h2), this._$Em = null;
    }
  }
  _$AK(t2, s2) {
    const i4 = this.constructor, e2 = i4._$Eh.get(t2);
    if (void 0 !== e2 && this._$Em !== e2) {
      const t3 = i4.getPropertyOptions(e2), h2 = "function" == typeof t3.converter ? { fromAttribute: t3.converter } : void 0 !== t3.converter?.fromAttribute ? t3.converter : u$1;
      this._$Em = e2;
      const r2 = h2.fromAttribute(s2, t3.type);
      this[e2] = r2 ?? this._$Ej?.get(e2) ?? r2, this._$Em = null;
    }
  }
  requestUpdate(t2, s2, i4, e2 = false, h2) {
    if (void 0 !== t2) {
      const r2 = this.constructor;
      if (false === e2 && (h2 = this[t2]), i4 ??= r2.getPropertyOptions(t2), !((i4.hasChanged ?? f$2)(h2, s2) || i4.useDefault && i4.reflect && h2 === this._$Ej?.get(t2) && !this.hasAttribute(r2._$Eu(t2, i4)))) return;
      this.C(t2, s2, i4);
    }
    false === this.isUpdatePending && (this._$ES = this._$EP());
  }
  C(t2, s2, { useDefault: i4, reflect: e2, wrapped: h2 }, r2) {
    i4 && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(t2) && (this._$Ej.set(t2, r2 ?? s2 ?? this[t2]), true !== h2 || void 0 !== r2) || (this._$AL.has(t2) || (this.hasUpdated || i4 || (s2 = void 0), this._$AL.set(t2, s2)), true === e2 && this._$Em !== t2 && (this._$Eq ??= /* @__PURE__ */ new Set()).add(t2));
  }
  async _$EP() {
    this.isUpdatePending = true;
    try {
      await this._$ES;
    } catch (t3) {
      Promise.reject(t3);
    }
    const t2 = this.scheduleUpdate();
    return null != t2 && await t2, !this.isUpdatePending;
  }
  scheduleUpdate() {
    return this.performUpdate();
  }
  performUpdate() {
    if (!this.isUpdatePending) return;
    if (!this.hasUpdated) {
      if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
        for (const [t4, s3] of this._$Ep) this[t4] = s3;
        this._$Ep = void 0;
      }
      const t3 = this.constructor.elementProperties;
      if (t3.size > 0) for (const [s3, i4] of t3) {
        const { wrapped: t4 } = i4, e2 = this[s3];
        true !== t4 || this._$AL.has(s3) || void 0 === e2 || this.C(s3, void 0, i4, e2);
      }
    }
    let t2 = false;
    const s2 = this._$AL;
    try {
      t2 = this.shouldUpdate(s2), t2 ? (this.willUpdate(s2), this._$EO?.forEach((t3) => t3.hostUpdate?.()), this.update(s2)) : this._$EM();
    } catch (s3) {
      throw t2 = false, this._$EM(), s3;
    }
    t2 && this._$AE(s2);
  }
  willUpdate(t2) {
  }
  _$AE(t2) {
    this._$EO?.forEach((t3) => t3.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = true, this.firstUpdated(t2)), this.updated(t2);
  }
  _$EM() {
    this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = false;
  }
  get updateComplete() {
    return this.getUpdateComplete();
  }
  getUpdateComplete() {
    return this._$ES;
  }
  shouldUpdate(t2) {
    return true;
  }
  update(t2) {
    this._$Eq &&= this._$Eq.forEach((t3) => this._$ET(t3, this[t3])), this._$EM();
  }
  updated(t2) {
  }
  firstUpdated(t2) {
  }
};
y$1.elementStyles = [], y$1.shadowRootOptions = { mode: "open" }, y$1[d$1("elementProperties")] = /* @__PURE__ */ new Map(), y$1[d$1("finalized")] = /* @__PURE__ */ new Map(), p$2?.({ ReactiveElement: y$1 }), (a$1.reactiveElementVersions ??= []).push("2.1.2");
const t$1 = globalThis, i$3 = (t2) => t2, s$3 = t$1.trustedTypes, e$1 = s$3 ? s$3.createPolicy("lit-html", { createHTML: (t2) => t2 }) : void 0, h$2 = "$lit$", o$2 = `lit$${Math.random().toFixed(9).slice(2)}$`, n$3 = "?" + o$2, r$2 = `<${n$3}>`, l$1 = document, c$2 = () => l$1.createComment(""), a = (t2) => null === t2 || "object" != typeof t2 && "function" != typeof t2, u = Array.isArray, d = (t2) => u(t2) || "function" == typeof t2?.[Symbol.iterator], f$1 = "[ 	\n\f\r]", v = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, _ = /-->/g, m$2 = />/g, p$1 = RegExp(`>|${f$1}(?:([^\\s"'>=/]+)(${f$1}*=${f$1}*(?:[^\x20\t
\f\r"'\`<>=]|("|')|))|$)`, "g"), g = /'/g, $ = /"/g, y2 = /^(?:script|style|textarea|title)$/i, x = (t2) => (i4, ...s2) => ({ _$litType$: t2, strings: i4, values: s2 }), b = x(1), E = /* @__PURE__ */ Symbol.for("lit-noChange"), A = /* @__PURE__ */ Symbol.for("lit-nothing"), C = /* @__PURE__ */ new WeakMap(), P = l$1.createTreeWalker(l$1, 129);
function V(t2, i4) {
  if (!u(t2) || !t2.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return void 0 !== e$1 ? e$1.createHTML(i4) : i4;
}
const N = (t2, i4) => {
  const s2 = t2.length - 1, e2 = [];
  let n3, l2 = 2 === i4 ? "<svg>" : 3 === i4 ? "<math>" : "", c2 = v;
  for (let i5 = 0; i5 < s2; i5++) {
    const s3 = t2[i5];
    let a2, u2, d2 = -1, f2 = 0;
    for (; f2 < s3.length && (c2.lastIndex = f2, u2 = c2.exec(s3), null !== u2); ) f2 = c2.lastIndex, c2 === v ? "!--" === u2[1] ? c2 = _ : void 0 !== u2[1] ? c2 = m$2 : void 0 !== u2[2] ? (y2.test(u2[2]) && (n3 = RegExp("</" + u2[2], "g")), c2 = p$1) : void 0 !== u2[3] && (c2 = p$1) : c2 === p$1 ? ">" === u2[0] ? (c2 = n3 ?? v, d2 = -1) : void 0 === u2[1] ? d2 = -2 : (d2 = c2.lastIndex - u2[2].length, a2 = u2[1], c2 = void 0 === u2[3] ? p$1 : '"' === u2[3] ? $ : g) : c2 === $ || c2 === g ? c2 = p$1 : c2 === _ || c2 === m$2 ? c2 = v : (c2 = p$1, n3 = void 0);
    const x2 = c2 === p$1 && t2[i5 + 1].startsWith("/>") ? " " : "";
    l2 += c2 === v ? s3 + r$2 : d2 >= 0 ? (e2.push(a2), s3.slice(0, d2) + h$2 + s3.slice(d2) + o$2 + x2) : s3 + o$2 + (-2 === d2 ? i5 : x2);
  }
  return [V(t2, l2 + (t2[s2] || "<?>") + (2 === i4 ? "</svg>" : 3 === i4 ? "</math>" : "")), e2];
};
class S {
  constructor({ strings: t2, _$litType$: i4 }, e2) {
    let r2;
    this.parts = [];
    let l2 = 0, a2 = 0;
    const u2 = t2.length - 1, d2 = this.parts, [f2, v2] = N(t2, i4);
    if (this.el = S.createElement(f2, e2), P.currentNode = this.el.content, 2 === i4 || 3 === i4) {
      const t3 = this.el.content.firstChild;
      t3.replaceWith(...t3.childNodes);
    }
    for (; null !== (r2 = P.nextNode()) && d2.length < u2; ) {
      if (1 === r2.nodeType) {
        if (r2.hasAttributes()) for (const t3 of r2.getAttributeNames()) if (t3.endsWith(h$2)) {
          const i5 = v2[a2++], s2 = r2.getAttribute(t3).split(o$2), e3 = /([.?@])?(.*)/.exec(i5);
          d2.push({ type: 1, index: l2, name: e3[2], strings: s2, ctor: "." === e3[1] ? I : "?" === e3[1] ? L : "@" === e3[1] ? z : H }), r2.removeAttribute(t3);
        } else t3.startsWith(o$2) && (d2.push({ type: 6, index: l2 }), r2.removeAttribute(t3));
        if (y2.test(r2.tagName)) {
          const t3 = r2.textContent.split(o$2), i5 = t3.length - 1;
          if (i5 > 0) {
            r2.textContent = s$3 ? s$3.emptyScript : "";
            for (let s2 = 0; s2 < i5; s2++) r2.append(t3[s2], c$2()), P.nextNode(), d2.push({ type: 2, index: ++l2 });
            r2.append(t3[i5], c$2());
          }
        }
      } else if (8 === r2.nodeType) if (r2.data === n$3) d2.push({ type: 2, index: l2 });
      else {
        let t3 = -1;
        for (; -1 !== (t3 = r2.data.indexOf(o$2, t3 + 1)); ) d2.push({ type: 7, index: l2 }), t3 += o$2.length - 1;
      }
      l2++;
    }
  }
  static createElement(t2, i4) {
    const s2 = l$1.createElement("template");
    return s2.innerHTML = t2, s2;
  }
}
function M(t2, i4, s2 = t2, e2) {
  if (i4 === E) return i4;
  let h2 = void 0 !== e2 ? s2._$Co?.[e2] : s2._$Cl;
  const o2 = a(i4) ? void 0 : i4._$litDirective$;
  return h2?.constructor !== o2 && (h2?._$AO?.(false), void 0 === o2 ? h2 = void 0 : (h2 = new o2(t2), h2._$AT(t2, s2, e2)), void 0 !== e2 ? (s2._$Co ??= [])[e2] = h2 : s2._$Cl = h2), void 0 !== h2 && (i4 = M(t2, h2._$AS(t2, i4.values), h2, e2)), i4;
}
class R {
  constructor(t2, i4) {
    this._$AV = [], this._$AN = void 0, this._$AD = t2, this._$AM = i4;
  }
  get parentNode() {
    return this._$AM.parentNode;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  u(t2) {
    const { el: { content: i4 }, parts: s2 } = this._$AD, e2 = (t2?.creationScope ?? l$1).importNode(i4, true);
    P.currentNode = e2;
    let h2 = P.nextNode(), o2 = 0, n3 = 0, r2 = s2[0];
    for (; void 0 !== r2; ) {
      if (o2 === r2.index) {
        let i5;
        2 === r2.type ? i5 = new k(h2, h2.nextSibling, this, t2) : 1 === r2.type ? i5 = new r2.ctor(h2, r2.name, r2.strings, this, t2) : 6 === r2.type && (i5 = new Z(h2, this, t2)), this._$AV.push(i5), r2 = s2[++n3];
      }
      o2 !== r2?.index && (h2 = P.nextNode(), o2++);
    }
    return P.currentNode = l$1, e2;
  }
  p(t2) {
    let i4 = 0;
    for (const s2 of this._$AV) void 0 !== s2 && (void 0 !== s2.strings ? (s2._$AI(t2, s2, i4), i4 += s2.strings.length - 2) : s2._$AI(t2[i4])), i4++;
  }
}
class k {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(t2, i4, s2, e2) {
    this.type = 2, this._$AH = A, this._$AN = void 0, this._$AA = t2, this._$AB = i4, this._$AM = s2, this.options = e2, this._$Cv = e2?.isConnected ?? true;
  }
  get parentNode() {
    let t2 = this._$AA.parentNode;
    const i4 = this._$AM;
    return void 0 !== i4 && 11 === t2?.nodeType && (t2 = i4.parentNode), t2;
  }
  get startNode() {
    return this._$AA;
  }
  get endNode() {
    return this._$AB;
  }
  _$AI(t2, i4 = this) {
    t2 = M(this, t2, i4), a(t2) ? t2 === A || null == t2 || "" === t2 ? (this._$AH !== A && this._$AR(), this._$AH = A) : t2 !== this._$AH && t2 !== E && this._(t2) : void 0 !== t2._$litType$ ? this.$(t2) : void 0 !== t2.nodeType ? this.T(t2) : d(t2) ? this.k(t2) : this._(t2);
  }
  O(t2) {
    return this._$AA.parentNode.insertBefore(t2, this._$AB);
  }
  T(t2) {
    this._$AH !== t2 && (this._$AR(), this._$AH = this.O(t2));
  }
  _(t2) {
    this._$AH !== A && a(this._$AH) ? this._$AA.nextSibling.data = t2 : this.T(l$1.createTextNode(t2)), this._$AH = t2;
  }
  $(t2) {
    const { values: i4, _$litType$: s2 } = t2, e2 = "number" == typeof s2 ? this._$AC(t2) : (void 0 === s2.el && (s2.el = S.createElement(V(s2.h, s2.h[0]), this.options)), s2);
    if (this._$AH?._$AD === e2) this._$AH.p(i4);
    else {
      const t3 = new R(e2, this), s3 = t3.u(this.options);
      t3.p(i4), this.T(s3), this._$AH = t3;
    }
  }
  _$AC(t2) {
    let i4 = C.get(t2.strings);
    return void 0 === i4 && C.set(t2.strings, i4 = new S(t2)), i4;
  }
  k(t2) {
    u(this._$AH) || (this._$AH = [], this._$AR());
    const i4 = this._$AH;
    let s2, e2 = 0;
    for (const h2 of t2) e2 === i4.length ? i4.push(s2 = new k(this.O(c$2()), this.O(c$2()), this, this.options)) : s2 = i4[e2], s2._$AI(h2), e2++;
    e2 < i4.length && (this._$AR(s2 && s2._$AB.nextSibling, e2), i4.length = e2);
  }
  _$AR(t2 = this._$AA.nextSibling, s2) {
    for (this._$AP?.(false, true, s2); t2 !== this._$AB; ) {
      const s3 = i$3(t2).nextSibling;
      i$3(t2).remove(), t2 = s3;
    }
  }
  setConnected(t2) {
    void 0 === this._$AM && (this._$Cv = t2, this._$AP?.(t2));
  }
}
class H {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(t2, i4, s2, e2, h2) {
    this.type = 1, this._$AH = A, this._$AN = void 0, this.element = t2, this.name = i4, this._$AM = e2, this.options = h2, s2.length > 2 || "" !== s2[0] || "" !== s2[1] ? (this._$AH = Array(s2.length - 1).fill(new String()), this.strings = s2) : this._$AH = A;
  }
  _$AI(t2, i4 = this, s2, e2) {
    const h2 = this.strings;
    let o2 = false;
    if (void 0 === h2) t2 = M(this, t2, i4, 0), o2 = !a(t2) || t2 !== this._$AH && t2 !== E, o2 && (this._$AH = t2);
    else {
      const e3 = t2;
      let n3, r2;
      for (t2 = h2[0], n3 = 0; n3 < h2.length - 1; n3++) r2 = M(this, e3[s2 + n3], i4, n3), r2 === E && (r2 = this._$AH[n3]), o2 ||= !a(r2) || r2 !== this._$AH[n3], r2 === A ? t2 = A : t2 !== A && (t2 += (r2 ?? "") + h2[n3 + 1]), this._$AH[n3] = r2;
    }
    o2 && !e2 && this.j(t2);
  }
  j(t2) {
    t2 === A ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t2 ?? "");
  }
}
class I extends H {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t2) {
    this.element[this.name] = t2 === A ? void 0 : t2;
  }
}
class L extends H {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t2) {
    this.element.toggleAttribute(this.name, !!t2 && t2 !== A);
  }
}
class z extends H {
  constructor(t2, i4, s2, e2, h2) {
    super(t2, i4, s2, e2, h2), this.type = 5;
  }
  _$AI(t2, i4 = this) {
    if ((t2 = M(this, t2, i4, 0) ?? A) === E) return;
    const s2 = this._$AH, e2 = t2 === A && s2 !== A || t2.capture !== s2.capture || t2.once !== s2.once || t2.passive !== s2.passive, h2 = t2 !== A && (s2 === A || e2);
    e2 && this.element.removeEventListener(this.name, this, s2), h2 && this.element.addEventListener(this.name, this, t2), this._$AH = t2;
  }
  handleEvent(t2) {
    "function" == typeof this._$AH ? this._$AH.call(this.options?.host ?? this.element, t2) : this._$AH.handleEvent(t2);
  }
}
class Z {
  constructor(t2, i4, s2) {
    this.element = t2, this.type = 6, this._$AN = void 0, this._$AM = i4, this.options = s2;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t2) {
    M(this, t2);
  }
}
const B = t$1.litHtmlPolyfillSupport;
B?.(S, k), (t$1.litHtmlVersions ??= []).push("3.3.3");
const D = (t2, i4, s2) => {
  const e2 = s2?.renderBefore ?? i4;
  let h2 = e2._$litPart$;
  if (void 0 === h2) {
    const t3 = s2?.renderBefore ?? null;
    e2._$litPart$ = h2 = new k(i4.insertBefore(c$2(), t3), t3, void 0, s2 ?? {});
  }
  return h2._$AI(t2), h2;
};
const s$2 = globalThis;
let i$2 = class i extends y$1 {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const t2 = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= t2.firstChild, t2;
  }
  update(t2) {
    const r2 = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(t2), this._$Do = D(r2, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(true);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(false);
  }
  render() {
    return E;
  }
};
i$2._$litElement$ = true, i$2["finalized"] = true, s$2.litElementHydrateSupport?.({ LitElement: i$2 });
const o$1 = s$2.litElementPolyfillSupport;
o$1?.({ LitElement: i$2 });
(s$2.litElementVersions ??= []).push("4.2.2");
const object = (v2) => typeof v2 === "object" && v2 !== null && !Array.isArray(v2);
function parseMeterReadings(value) {
  const fail2 = () => {
    throw new Error("Invalid live meter readings");
  };
  if (!object(value) || typeof value.device_id !== "string" || typeof value.connected !== "boolean" || !Number.isInteger(value.connection_generation) || Number(value.connection_generation) < 0 || !Array.isArray(value.channels) || !Array.isArray(value.voltage_references))
    return fail2();
  const measurement = (v2) => {
    if (v2 === null) return null;
    if (!object(v2) || typeof v2.value !== "number" || !Number.isFinite(v2.value) || typeof v2.unit !== "string" || typeof v2.stale !== "boolean" || typeof v2.age_seconds !== "number" || !Number.isFinite(v2.age_seconds) || v2.age_seconds < 0 || !Number.isInteger(v2.connection_generation) || Number(v2.connection_generation) < 0 || typeof v2.sample_id !== "string" || !v2.sample_id)
      return fail2();
    return v2;
  };
  const channels = value.channels.map((c2) => {
    if (!object(c2) || !Number.isInteger(c2.channel) || Number(c2.channel) < 1 || Number(c2.channel) > 42)
      return fail2();
    return {
      channel: Number(c2.channel),
      watts: measurement(c2.watts),
      amps: measurement(c2.amps)
    };
  });
  if (new Set(channels.map((c2) => c2.channel)).size !== channels.length || channels.some(
    (c2) => c2.watts && c2.watts.unit !== "W" || c2.amps && c2.amps.unit !== "A"
  ))
    return fail2();
  const voltage_references = value.voltage_references.map((v2) => {
    if (!object(v2) || typeof v2.reference_id !== "string" || v2.label !== void 0 && typeof v2.label !== "string" || v2.group_key !== void 0 && typeof v2.group_key !== "string" || v2.phase !== void 0 && v2.phase !== "A")
      return fail2();
    return {
      reference_id: v2.reference_id,
      ...v2.label === void 0 ? {} : { label: v2.label },
      ...v2.group_key === void 0 ? {} : { group_key: v2.group_key },
      ...v2.phase === void 0 ? {} : { phase: v2.phase },
      volts: measurement(v2.volts)
    };
  });
  if (new Set(voltage_references.map((v2) => v2.reference_id)).size !== voltage_references.length || voltage_references.some(
    (v2) => !v2.reference_id || v2.volts && v2.volts.unit !== "V"
  ))
    return fail2();
  return {
    device_id: value.device_id,
    connected: value.connected,
    connection_generation: Number(value.connection_generation),
    channels,
    voltage_references
  };
}
const PREFIX = "circuitsetup_energy_meter_helper/";
const PRIVATE_FIELD = /(?:^|_)(?:api_?key|contents?|credentials?|encryption(?:_key)?|logs?|noise_?psk|output_tail|password|prior(?:_content)?|proposed_content|raw(?:_logs?)?|secrets?|ssid|tokens?|yaml)(?:$|_)/i;
const SECRET_VALUE = /(?:api[_ -]?key|password|secret|ssid|token)\s*[:=]/i;
const DIFF_SECRET_VALUE = /(?:authorization|cookie|ssid)\s*[:=]|[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]+@/i;
const SAFE_REDACTED_DIFF_LINE = /^[ +\-]?\s*(?:[^:\r\n]+:\s*)?\[redacted\]\s*$/i;
const CONTROL$1 = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
const PROPERTY_CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const SETUP_STATES = /* @__PURE__ */ new Set(["no_device", "installer_guide", "waiting_for_discovery", "device_discovered", "waiting_for_adoption", "reading_config", "topology_review", "ct_configuration", "config_review", "config_writing", "config_validating", "config_compiling", "waiting_for_install_confirmation", "config_installing", "waiting_for_reconnect", "ready_for_calibration", "failed"]);
const TRANSACTION_STATES = /* @__PURE__ */ new Set(["previewed", "write_confirmed", "written", "validated", "compiled", "install_confirmation_required", "installing", "reconnecting", "verified", "rolled_back", "failed"]);
const SESSION_STATES = /* @__PURE__ */ new Set(["safety_required", "preflight_failed", "ready", "stable", "unstable", "applied_pending_restart_verification", "result_outside_tolerance", "partial", "indeterminate", "verified", "cancelled", "gains_verified_offsets_pending", "offset_configuration_selected", "captured_pending_configuration"]);
const CONNECTIONS$1 = /* @__PURE__ */ new Set(["wifi", "ethernet_lilygo", "ethernet_waveshare", "unknown"]);
const ELECTRICAL_SYSTEMS = /* @__PURE__ */ new Set(["split_phase_120_240", "single_phase_230", "three_phase", "custom"]);
const VOLTAGE_LAYOUTS = /* @__PURE__ */ new Set(["standard", "multi_reference", "custom"]);
const CIRCUIT_ROLES = /* @__PURE__ */ new Set(["grid", "solar", "generator", "subpanel", "branch", "two_pole", "custom", "unused"]);
const MEASUREMENT_METHODS = /* @__PURE__ */ new Set(["direct", "two_ct_sum", "one_ct_double_power", "both_conductors_one_ct"]);
const ENERGY_MODES = /* @__PURE__ */ new Set(["none", "consumption", "bidirectional", "generation"]);
const UPDATE_INTERVALS = /* @__PURE__ */ new Set([1, 2, 5, 10, 30, 60]);
const EVIDENCE_SOURCES = /* @__PURE__ */ new Set(["config_project", "config_packages", "dashboard_import", "native_project", "native_entity_counts"]);
const PHASES = /* @__PURE__ */ new Set(["A", "B", "C"]);
const JOB_STAGES = /* @__PURE__ */ new Set(["connecting", "uploading", "writing", "verifying", "completed", "transfer"]);
const TRANSACTION_EVIDENCE = /* @__PURE__ */ new Set(["write_failed", "write_not_applied", "write_recovery_required", "source_changed", "validation_failed", "validation_unavailable", "compile_failed", "upload_failed", "upload_outcome_unknown", "reconnect_unavailable", "meter_communication_failed", "identity_mismatch", "topology_mismatch", "entity_mismatch", "sensor_count_mismatch", "persistence_failed", "rollback_failed", "cancelled"]);
const TRANSACTION_PROGRESS = /* @__PURE__ */ new Set(["config_written", "config_validated", "firmware_compiled", "ota_attempted", "ota_uploaded", "device_verified", "metadata_persisted", "config_restored"]);
const TRANSACTION_FAILURE_STAGES = /* @__PURE__ */ new Set(["validating", "building", "installing", "verifying_meter"]);
const TRANSACTION_FAILURE_REASONS = /* @__PURE__ */ new Set(["unknown", "missing_package", "unsupported_component_option", "required_secret", "conflicting_managed_override", "validation_rejected", "compile_rejected", "upload_failed", "verification_incomplete", "meter_communication_failed"]);
const PREFLIGHT_CODES = /* @__PURE__ */ new Set(["count_mismatch", "invalid_kind", "invalid_unit", "invalid_range", "invalid_step", "unavailable", "zero_ack", "device_busy"]);
const AUTHORITATIVE_EVIDENCE = /* @__PURE__ */ new Set(["config_project", "config_packages", "native_project"]);
const CHANGE_KEY = /^(?:meter|voltage_reference|channel|aggregate|package|calibration)\.[a-z0-9_.-]+$/;
const MAC = /^[0-9a-f]{12}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const SERVER_ID = /^[0-9a-f]{32}$/;
const CONFIGURATION = /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?\.yaml$/;
const FIRMWARE_PRODUCT_ID = /^[a-z0-9][a-z0-9_-]{0,127}$/;
const ESPHOME_VERSION = /^[0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2}(?:-[A-Za-z0-9.-]+)?$/;
const TRANSACTION_OPERATIONS = /* @__PURE__ */ new Set(["preview_ct_config", "preview_meter_configuration", "prepare_calibration", "preview_calibrated_gains", "apply_ct_config", "compile_ct_config", "install_ct_config", "abandon_ct_config", "rollback_ct_config", "subscribe_config_transaction"]);
const OFFSET_CAPABILITIES = /* @__PURE__ */ new Set(["available", "unavailable", "invalid"]);
const OFFSET_DISPOSITIONS = /* @__PURE__ */ new Set(["not_started", "in_progress", "completed", "skipped", "partial"]);
const OFFSET_STAGE_STATES = /* @__PURE__ */ new Set(["not_started", "in_progress", "completed", "skipped", "partial", "indeterminate"]);
const OFFSET_RESULT_STATES = /* @__PURE__ */ new Set(["applied_pending_restart_verification", "captured_pending_configuration", "partial", "indeterminate"]);
const PACKAGE_CAPABILITY_STATES = /* @__PURE__ */ new Set(["already_present", "available_to_prepare", "cannot_safely_manage"]);
const PACKAGE_CAPABILITY_REASONS = /* @__PURE__ */ new Set(["official_package_present", "official_source_ready", "unsupported_package_source", "ambiguous_package_source", "package_source_unavailable", "duplicate_package_reference"]);
const CALIBRATION_PREPARATION_REASONS = /* @__PURE__ */ new Set(["calibration_package_present", "calibration_source_ready", "calibration_flag_unavailable", "calibration_flag_invalid", "unsupported_package_source", "ambiguous_package_source", "package_source_unavailable", "duplicate_package_reference"]);
const PACKAGE_FEATURES = /* @__PURE__ */ new Set(["power_quality", "status_fields"]);
function record(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} response is invalid`);
  return value;
}
function array(value, label, limit = 100) {
  if (!Array.isArray(value) || value.length > limit) throw new Error(`${label} response is invalid`);
  return value;
}
function string(value, label, nullable = false) {
  if (nullable && value === null) return null;
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} response is invalid`);
  return value;
}
function id(value, label) {
  const result = string(value, label);
  if (result.length > 128) throw new Error(`${label} response is invalid`);
  return result;
}
function number(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} response is invalid`);
  return value;
}
function integer(value, label) {
  const result = number(value, label);
  if (!Number.isInteger(result)) throw new Error(`${label} response is invalid`);
  return result;
}
function boolean(value, label, nullable = false) {
  if (nullable && value === null) return null;
  if (typeof value !== "boolean") throw new Error(`${label} response is invalid`);
  return value;
}
function enumeration(value, values, label) {
  const result = string(value, label);
  if (!values.has(result)) throw new Error(`${label} response is invalid`);
  return result;
}
function optionalString(value, label) {
  if (value !== void 0) string(value, label, true);
}
function close(actual, expected) {
  return Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(actual), Math.abs(expected));
}
function exactKeys(item, keys, label) {
  const actual = Object.keys(item);
  if (actual.length !== keys.length || actual.some((key) => !keys.includes(key))) throw new Error(`${label} response is invalid`);
}
function exactStrings(actual, expected) {
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}
function device(value, label) {
  const item = record(value, label);
  string(item.entry_id, label);
  string(item.title, label);
  string(item.project_name, label);
  string(item.project_version, label, true);
  boolean(item.importable, label, true);
  string(item.configuration, label, true);
}
function existingDevice(value, label) {
  const item = record(value, label);
  exactKeys(item, ["entry_id", "title", "project_name", "project_version", "compatibility"], label);
  string(item.entry_id, label);
  string(item.title, label);
  string(item.project_name, label, true);
  string(item.project_version, label, true);
  const compatibility = array(item.compatibility, label, 8).map((entry) => string(entry, label));
  return {
    entry_id: item.entry_id,
    title: item.title,
    project_name: item.project_name,
    project_version: item.project_version,
    compatibility
  };
}
function setup(value, label) {
  const item = record(value, label);
  enumeration(item.state, SETUP_STATES, label);
  array(item.devices, label).forEach((entry) => device(entry, label));
  if (item.configuration_authoritative !== void 0) boolean(item.configuration_authoritative, label);
  if (item.bound_device_id !== void 0 && item.bound_device_id !== null) string(item.bound_device_id, label);
  if (item.installer_intent !== void 0) {
    const intent = record(item.installer_intent, label);
    const count = integer(intent.addon_count, label);
    if (count < 0 || count > 6) throw new Error(`${label} response is invalid`);
    const connection = enumeration(intent.connection_type, CONNECTIONS$1, label);
    if (connection === "unknown") throw new Error(`${label} response is invalid`);
    if (intent.power_quality === void 0 !== (intent.status_fields === void 0)) {
      throw new Error(`${label} response is invalid`);
    }
    if (intent.power_quality !== void 0) packageOptions$1(intent, label, count + 1);
    const productId = intent.firmware_product_id;
    const version = intent.esphome_version;
    if (productId === void 0 !== (version === void 0) || productId !== void 0 && (typeof productId !== "string" || productId.length > 160 || !FIRMWARE_PRODUCT_ID.test(productId)) || version !== void 0 && (typeof version !== "string" || version.length > 160 || !ESPHOME_VERSION.test(version))) {
      throw new Error(`${label} response is invalid`);
    }
    if (intent.electrical_system === void 0 !== (intent.line_frequency_hz === void 0) || intent.electrical_system !== void 0 && (!ELECTRICAL_SYSTEMS.has(intent.electrical_system) || ![50, 60].includes(integer(intent.line_frequency_hz, label)))) {
      throw new Error(`${label} response is invalid`);
    }
  }
  return value;
}
function topology(value, label, inspection = false) {
  const item = record(value, label);
  exactKeys(item, ["addon_count", "board_count", "ct_count", "group_count", "connection_type", "voltage_layout", "project_name", "evidence"], label);
  const addonCount = integer(item.addon_count, label);
  const boardCount = integer(item.board_count, label);
  const ctCount = integer(item.ct_count, label);
  const groupCount = integer(item.group_count, label);
  if (addonCount < 0 || addonCount > 6 || boardCount < 1 || boardCount > 7 || ctCount < 6 || ctCount > 42 || groupCount < 2 || groupCount > 14 || boardCount !== addonCount + 1 || ctCount !== 6 * boardCount || groupCount !== 2 * boardCount) throw new Error(`${label} response is invalid`);
  enumeration(item.connection_type, CONNECTIONS$1, label);
  string(item.voltage_layout, label);
  string(item.project_name, label);
  const evidenceItems = array(item.evidence, label);
  if (evidenceItems.length < 1 || evidenceItems.length > EVIDENCE_SOURCES.size) throw new Error(`${label} response is invalid`);
  const sources = evidenceItems.map((entry) => {
    const evidence = record(entry, label);
    exactKeys(evidence, ["source", "addon_count", "detail"], label);
    const source = enumeration(evidence.source, EVIDENCE_SOURCES, label);
    const evidenceAddons = integer(evidence.addon_count, label);
    if (evidenceAddons < 0 || evidenceAddons > 6) throw new Error(`${label} response is invalid`);
    string(evidence.detail, label);
    return source;
  });
  if (new Set(sources).size !== sources.length || !sources.some((source) => AUTHORITATIVE_EVIDENCE.has(source) || inspection && source === "native_entity_counts")) throw new Error(`${label} response is invalid`);
  return value;
}
function topologyResponse(value, label) {
  const item = record(value, label);
  if ("topology" in item) {
    const parsed = topology(item.topology, label);
    if (item.configuration_authoritative !== void 0) boolean(item.configuration_authoritative, label);
    if (item.package_options !== void 0) packageOptions$1(item.package_options, label, parsed.board_count);
    if (item.package_capabilities !== void 0 && packageCapabilities(item.package_capabilities, label, parsed.board_count).length !== parsed.board_count * 2) {
      throw new Error(`${label} response is invalid`);
    }
    if (item.calibration_preparation !== void 0) calibrationPreparation(item.calibration_preparation, label);
    return value;
  }
  return topology(value, label);
}
function packageCapabilities(value, label, boardCount) {
  return array(value, label, 14).map((entry) => {
    const item = record(entry, label);
    exactKeys(item, ["feature", "board_index", "state", "reason_code"], label);
    const feature = string(item.feature, label);
    const board = integer(item.board_index, label);
    if (!PACKAGE_FEATURES.has(feature) || board < 0 || board >= boardCount) throw new Error(`${label} response is invalid`);
    const state = enumeration(item.state, PACKAGE_CAPABILITY_STATES, label);
    const reason = string(item.reason_code, label);
    if (!PACKAGE_CAPABILITY_REASONS.has(reason)) throw new Error(`${label} response is invalid`);
    return { feature, board_index: board, state, reason_code: reason };
  });
}
function calibrationPreparation(value, label) {
  const item = record(value, label);
  exactKeys(item, ["state", "reason_code"], label);
  const state = enumeration(item.state, PACKAGE_CAPABILITY_STATES, label);
  const reason = string(item.reason_code, label);
  if (!CALIBRATION_PREPARATION_REASONS.has(reason)) throw new Error(`${label} response is invalid`);
  return { state, reason_code: reason };
}
function existingInspection(value, label) {
  const item = record(value, label);
  exactKeys(item, ["device", "configuration", "source_sha256", "topology", "package_options", "package_capabilities", "calibration_preparation"], label);
  const candidate = existingDevice(item.device, label);
  const parsedTopology = topology(item.topology, label, true);
  const configuration = string(item.configuration, label);
  if (!CONFIGURATION.test(configuration) || !SHA256.test(string(item.source_sha256, label))) throw new Error(`${label} response is invalid`);
  const options = packageOptions$1(item.package_options, label, parsedTopology.board_count);
  const capabilities = packageCapabilities(item.package_capabilities, label, parsedTopology.board_count);
  if (capabilities.length !== parsedTopology.board_count * 2) throw new Error(`${label} response is invalid`);
  const preparation = calibrationPreparation(item.calibration_preparation, label);
  return {
    device: candidate,
    configuration,
    source_sha256: item.source_sha256,
    topology: parsedTopology,
    package_options: options,
    package_capabilities: capabilities,
    calibration_preparation: preparation
  };
}
function totalOutputs(value, label) {
  const item = record(value, label);
  exactKeys(item, ["watts", "amps", "kwh"], label);
  for (const key of ["watts", "amps", "kwh"]) boolean(item[key], label);
}
function configurationImpact(value, label, updateInterval) {
  const impact = record(value, label);
  const counts = ["enabled_channel_count", "numeric_entity_count", "text_entity_count", "energy_entity_count", "public_total_entity_count", "internal_total_sensor_count"];
  exactKeys(impact, [...counts, "approximate_publications_per_second"], label);
  for (const key of counts) if (integer(impact[key], label) < 0) throw new Error(`${label} response is invalid`);
  const publications = number(impact.approximate_publications_per_second, label);
  const expected = (Number(impact.numeric_entity_count) + Number(impact.text_entity_count)) / updateInterval;
  if (publications < 0 || Math.abs(publications - expected) > Number.EPSILON * Math.max(1, publications, expected) * 8 || Number(impact.energy_entity_count) > Number(impact.numeric_entity_count) || Number(impact.public_total_entity_count) > Number(impact.numeric_entity_count)) throw new Error(`${label} response is invalid`);
  return value;
}
function leafChannels(value, label, count = 42) {
  const channels = array(value, label, 42).map((entry) => integer(entry, label));
  if (new Set(channels).size !== channels.length || channels.some((entry) => entry < 1 || entry > count)) throw new Error(`${label} response is invalid`);
  return channels;
}
function totalSources(value, label, count = 42, draft = false) {
  const sources = array(value, label, 82).map((entry) => {
    const item = record(entry, label);
    if (item.kind === "channel") {
      exactKeys(item, ["kind", "channel"], label);
      leafChannels([item.channel], label, count);
    } else if (item.kind === "native_total") {
      exactKeys(item, ["kind", "source_id"], label);
      id(item.source_id, label);
    } else if (item.kind === "aggregate") {
      exactKeys(item, ["kind", "aggregate_id"], label);
      id(item.aggregate_id, label);
    } else throw new Error(`${label} response is invalid`);
    return item;
  });
  if (!draft && !sources.length || new Set(sources.map((item) => `${String(item.kind)}:${String(item.channel ?? item.source_id ?? item.aggregate_id)}`)).size !== sources.length) throw new Error(`${label} response is invalid`);
  return sources;
}
function advancedTotal(value, label, count = 42, draft = false) {
  const item = record(value, label);
  exactKeys(item, ["aggregate_id", "name", "role", "sources", "measurement_method", "energy_mode", "outputs", "origin"], label);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id(item.aggregate_id, label))) throw new Error(`${label} response is invalid`);
  if (!draft || item.name !== "") string(item.name, label);
  enumeration(item.role, CIRCUIT_ROLES, label);
  const sources = totalSources(item.sources, label, count, draft);
  const method = enumeration(item.measurement_method, MEASUREMENT_METHODS, label);
  const cardinality = method === "two_ct_sum" ? 2 : method === "direct" ? void 0 : 1;
  if (cardinality !== void 0) {
    const wrongCount = draft ? sources.length > cardinality : sources.length !== cardinality;
    if (wrongCount || sources.some((source) => source.kind !== "channel")) throw new Error(`${label} response is invalid`);
  }
  const energy = enumeration(item.energy_mode, ENERGY_MODES, label);
  totalOutputs(item.outputs, label);
  if (energy === "none" && record(item.outputs, label).kwh) throw new Error(`${label} response is invalid`);
  enumeration(item.origin, /* @__PURE__ */ new Set(["advanced", "migrated"]), label);
  return item;
}
function automaticSettings(value, label) {
  const settings = array(value, label, 100).map((entry) => {
    const item = record(entry, label);
    exactKeys(item, ["candidate_id", "enabled", "outputs", ..."name" in item ? ["name"] : []], label);
    id(item.candidate_id, label);
    boolean(item.enabled, label);
    totalOutputs(item.outputs, label);
    optionalString(item.name, label);
    if (item.name === null) delete item.name;
    return item;
  });
  if (new Set(settings.map((item) => item.candidate_id)).size !== settings.length) throw new Error(`${label} response is invalid`);
  return settings;
}
function automaticCandidate(value, label, count = 42) {
  const item = record(value, label);
  exactKeys(item, ["candidate_id", "aggregate_id", "name", "role", "sources", "measurement_method", "energy_mode", "recommended_outputs"], label);
  id(item.candidate_id, label);
  id(item.aggregate_id, label);
  string(item.name, label);
  enumeration(item.role, CIRCUIT_ROLES, label);
  const sources = totalSources(item.sources, label, count);
  if (sources.length !== 2 || sources.some((source) => source.kind !== "channel") || item.measurement_method !== "two_ct_sum") throw new Error(`${label} response is invalid`);
  enumeration(item.energy_mode, ENERGY_MODES, label);
  totalOutputs(item.recommended_outputs, label);
  return item;
}
function automaticPreview(item, label, count = 42) {
  const limit = Math.floor(count / 2);
  const candidates = array(item.automatic_candidates, label, limit).map((entry) => automaticCandidate(entry, label, count));
  if (new Set(candidates.map((entry) => entry.candidate_id)).size !== candidates.length) throw new Error(`${label} response is invalid`);
  const resolved = array(item.automatic_totals, label, limit);
  if (resolved.length !== candidates.length) throw new Error(`${label} response is invalid`);
  resolved.forEach((entry, index) => {
    const total = record(entry, label);
    exactKeys(total, ["candidate", "enabled", "outputs"], label);
    const candidate = automaticCandidate(total.candidate, label, count);
    if (candidate.candidate_id !== candidates[index].candidate_id) throw new Error(`${label} response is invalid`);
    boolean(total.enabled, label);
    totalOutputs(total.outputs, label);
  });
  automaticSettings(item.stale_automatic_total_settings, label);
}
function totalsInventory(value, label, count) {
  const item = record(value, label);
  exactKeys(item, ["native_sources", "automatic_candidates", "automatic_totals", "stale_automatic_total_settings", "migration"], label);
  const native = array(item.native_sources, label, 8).map((entry) => {
    const source = record(entry, label);
    exactKeys(source, ["source_id", "label", "leaf_channels", "power_id", "current_id", "existing_energy_id", "upstream_defaults"], label);
    id(source.source_id, label);
    string(source.label, label);
    id(source.power_id, label);
    id(source.current_id, label);
    if (source.existing_energy_id !== null) id(source.existing_energy_id, label);
    if (!leafChannels(source.leaf_channels, label, count).length) throw new Error(`${label} response is invalid`);
    totalOutputs(source.upstream_defaults, label);
    return source;
  });
  if (new Set(native.map((entry) => entry.source_id)).size !== native.length || !native.some((entry) => entry.source_id === "overall")) throw new Error(`${label} response is invalid`);
  automaticPreview(item, label, count);
  const migration = record(item.migration, label);
  exactKeys(migration, ["parent_review_required", "legacy_parent_links", "native_visibility_confirmation_required", "native_visibility_resolved"], label);
  boolean(migration.parent_review_required, label);
  boolean(migration.native_visibility_confirmation_required, label);
  boolean(migration.native_visibility_resolved, label);
  array(migration.legacy_parent_links, label, 32).forEach((entry) => {
    const link = record(entry, label);
    exactKeys(link, ["child_id", "proposed_parent_id"], label);
    id(link.child_id, label);
    id(link.proposed_parent_id, label);
  });
  return item;
}
function totalsSummary(value, label, nativeIds, aggregateIds) {
  const keys = /* @__PURE__ */ new Set();
  for (const entry of array(value, label, nativeIds.size + aggregateIds.size)) {
    const row = record(entry, label);
    exactKeys(row, ["total_id", "kind", "ownership", "public_outputs", "internal_outputs", "unverified_outputs", ...row.kind === "native_total" ? ["native_sources"] : []], label);
    const key = `${enumeration(row.kind, /* @__PURE__ */ new Set(["native_total", "aggregate"]), label)}:${id(row.total_id, label)}`;
    if (keys.has(key)) throw new Error(`${label} response is invalid`);
    keys.add(key);
    if (!(row.kind === "native_total" ? nativeIds : aggregateIds).has(row.total_id)) throw new Error(`${label} response is invalid`);
    enumeration(row.ownership, /* @__PURE__ */ new Set(["helper_managed", "source_owned"]), label);
    for (const field of ["public_outputs", "internal_outputs", "unverified_outputs"]) {
      const outputs = array(row[field], label, 6);
      outputs.forEach((output) => enumeration(output, /* @__PURE__ */ new Set(["Watts", "Amps", "kWh", "Net Watts", "Import Watts", "Return-to-grid Watts", "Import kWh", "Return-to-grid kWh", "external custom kWh"]), label));
      if (new Set(outputs).size !== outputs.length) throw new Error(`${label} response is invalid`);
    }
    if (row.kind === "native_total") {
      const sources = array(row.native_sources, label, 7).map((source) => id(source, label));
      if (sources.length !== (row.total_id === "overall" ? nativeIds.size - 1 : 0) || new Set(sources).size !== sources.length || sources.some((source) => source === row.total_id || !nativeIds.has(source))) throw new Error(`${label} response is invalid`);
    }
  }
}
function totalDetails(value, label, inventory) {
  const response = record(value, label);
  exactKeys(response, ["plan_id", "source_sha256", "total_details"], label);
  if (response.plan_id !== inventory.plan_id || response.source_sha256 !== inventory.source_sha256) throw new Error(`${label} response is invalid`);
  totalsSummary(
    response.total_details,
    label,
    new Set(inventory.totals.native_sources.map((source) => source.source_id)),
    new Set([...inventory.configuration.aggregates, ...inventory.totals.automatic_candidates].map((total) => total.aggregate_id))
  );
  return response.total_details;
}
function totalGraphPreview(value, label, planId, sourceSha256, configuration) {
  const item = record(value, label);
  exactKeys(item, ["plan_id", "source_sha256", "automatic_candidates", "automatic_totals", "stale_automatic_total_settings", "graph", "configuration_impact"], label);
  configurationImpact(item.configuration_impact, label, configuration.meter.update_interval_s);
  if (item.plan_id !== planId || item.source_sha256 !== sourceSha256) throw new Error(`${label} response is invalid`);
  automaticPreview(item, label, configuration.channels.length);
  const graph = record(item.graph, label);
  exactKeys(graph, ["native_visibility", "ordered_nodes", "leaf_channels", "independent_overlap_warnings"], label);
  array(graph.native_visibility, label, 24).forEach((entry) => {
    const override = record(entry, label);
    exactKeys(override, ["sensor_id", "internal"], label);
    id(override.sensor_id, label);
    boolean(override.internal, label);
  });
  const nodes = array(graph.ordered_nodes, label, 32 + Math.floor(configuration.channels.length / 2));
  nodes.forEach((entry) => {
    const node = record(entry, label);
    exactKeys(node, ["aggregate", "power_id", "current_id", "sources", "power_required", "current_required", "energy_required"], label);
    advancedTotal(node.aggregate, label);
    id(node.power_id, label);
    id(node.current_id, label);
    for (const key of ["power_required", "current_required", "energy_required"]) boolean(node[key], label);
    array(node.sources, label, 82).forEach((entry2) => {
      const source = record(entry2, label);
      exactKeys(source, ["label", "power_id", "current_id", "leaf_channels"], label);
      string(source.label, label);
      id(source.power_id, label);
      id(source.current_id, label);
      leafChannels(source.leaf_channels, label);
    });
  });
  Object.values(record(graph.leaf_channels, label)).forEach((entry) => leafChannels(entry, label));
  array(graph.independent_overlap_warnings, label, nodes.length * (nodes.length - 1) / 2).forEach((entry) => {
    const warning = record(entry, label);
    exactKeys(warning, ["first_id", "second_id", "leaf_channels"], label);
    id(warning.first_id, label);
    id(warning.second_id, label);
    leafChannels(warning.leaf_channels, label);
  });
  return value;
}
function meterConfiguration(value, label) {
  const response = record(value, label);
  exactKeys(response, ["plan_id", "source_sha256", "topology", "configuration", "capabilities", "totals", "voltage_topology", "voltage_transformer_catalog", "ct_catalog", "warnings", "configuration_impact", "channels", "catalog"], label);
  const planId = string(response.plan_id, label);
  if (!SERVER_ID.test(planId) || !SHA256.test(string(response.source_sha256, label))) throw new Error(`${label} response is invalid`);
  const planTopology = topology(response.topology, label);
  const { voltageReferences, updateInterval, channels, configuration } = configurationFields(response, planTopology, label);
  const capabilities = record(response.capabilities, label);
  exactKeys(capabilities, ["configuration_authoritative", "native_totals_readable", "native_totals_writable", "managed_automatic_totals", "managed_advanced_totals", "multi_reference", "semantic_source", "reason_codes"], label);
  for (const key of ["configuration_authoritative", "native_totals_readable", "native_totals_writable", "managed_automatic_totals", "managed_advanced_totals", "multi_reference"]) boolean(capabilities[key], label);
  enumeration(capabilities.semantic_source, /* @__PURE__ */ new Set(["helper_managed", "legacy_inferred"]), label);
  array(capabilities.reason_codes, label, 8).forEach((reason) => string(reason, label));
  const voltageTopology = record(response.voltage_topology, label);
  exactKeys(voltageTopology, ["references", "source"], label);
  enumeration(voltageTopology.source, /* @__PURE__ */ new Set(["helper", "legacy"]), label);
  const topologyReferences = array(voltageTopology.references, label, planTopology.group_count).map((entry) => {
    const reference = array(entry, label, 2);
    if (reference.length !== 2) throw new Error(`${label} response is invalid`);
    const referenceId = id(reference[0], label);
    const groups = array(reference[1], label, 14).map((group) => id(group, label));
    if (!groups.length) throw new Error(`${label} response is invalid`);
    return [referenceId, groups];
  });
  if (topologyReferences.length !== voltageReferences.length || !exactStrings(topologyReferences.map(([reference]) => reference), voltageReferences.map((reference) => reference.reference_id)) || !topologyReferences.every(([, groups], index) => exactStrings(groups, voltageReferences[index].group_keys))) throw new Error(`${label} response is invalid`);
  const voltageCatalog = record(response.voltage_transformer_catalog, label);
  exactKeys(voltageCatalog, ["presets", "source_repository", "source_ref", "schema_version"], label);
  string(voltageCatalog.source_repository, label);
  if (!/^[0-9a-f]{40}$/.test(string(voltageCatalog.source_ref, label)) || integer(voltageCatalog.schema_version, label) !== 1) throw new Error(`${label} response is invalid`);
  const voltagePresets = array(voltageCatalog.presets, label, 64);
  if (!voltagePresets.length) throw new Error(`${label} response is invalid`);
  const voltageModelIds = /* @__PURE__ */ new Set();
  voltagePresets.forEach((entry) => {
    const preset = record(entry, label);
    exactKeys(preset, ["model_id", "label", "primary_nominal_v", "secondary_nominal_v", "default_gain_voltage", "notes"], label);
    const model = id(preset.model_id, label);
    if (voltageModelIds.has(model)) throw new Error(`${label} response is invalid`);
    voltageModelIds.add(model);
    string(preset.label, label);
    if (number(preset.primary_nominal_v, label) <= 0 || number(preset.secondary_nominal_v, label) <= 0) throw new Error(`${label} response is invalid`);
    const gain = integer(preset.default_gain_voltage, label);
    if (gain < 1 || gain > 65535) throw new Error(`${label} response is invalid`);
    string(preset.notes, label);
  });
  ctInventory({ plan_id: response.plan_id, source_sha256: response.source_sha256, channels: response.channels, catalog: response.catalog }, label);
  const ctCatalog = record(response.ct_catalog, label);
  exactKeys(ctCatalog, ["presets", "source_repository", "source_ref", "schema_version"], label);
  ctInventory({ plan_id: response.plan_id, source_sha256: response.source_sha256, channels: response.channels, catalog: response.ct_catalog }, label);
  array(response.warnings, label, 32).forEach((warning) => string(warning, label));
  const impact = configurationImpact(response.configuration_impact, label, updateInterval);
  const enabledChannels = channels.map((entry) => record(entry, label)).filter((entry) => entry.enabled);
  const statusFields = array(configuration.status_fields, label, 7);
  const textCount = enabledChannels.filter((entry) => statusFields[Math.floor((Number(entry.channel) - 1) / 6)]).length;
  if (impact.enabled_channel_count !== enabledChannels.length || impact.text_entity_count !== textCount || Number(impact.energy_entity_count) > Number(impact.numeric_entity_count)) throw new Error(`${label} response is invalid`);
  return value;
}
function validateDraftConfiguration(source, configuration) {
  HelperApi.assertPublicPayload(configuration);
  configurationFields({ configuration, totals: source.totals }, source.topology, "meter draft", true);
  return configuration;
}
function configurationFields(response, planTopology, label, draft = false) {
  const configuration = record(response.configuration, label);
  exactKeys(configuration, ["meter", "channels", "default_totals", "automatic_totals", "aggregates", "power_quality", "status_fields", "multi_reference_preparation_acknowledged", "totals_change_intent"], label);
  const meter = record(configuration.meter, label);
  exactKeys(meter, ["friendly_name", "electrical_system", "line_frequency_hz", "update_interval_s", "voltage_layout", "voltage_references"], label);
  if (!draft || meter.friendly_name !== "") string(meter.friendly_name, label);
  enumeration(meter.electrical_system, ELECTRICAL_SYSTEMS, label);
  const lineFrequency = integer(meter.line_frequency_hz, label);
  if (lineFrequency !== 50 && lineFrequency !== 60) throw new Error(`${label} response is invalid`);
  const updateInterval = integer(meter.update_interval_s, label);
  if (!UPDATE_INTERVALS.has(updateInterval)) throw new Error(`${label} response is invalid`);
  enumeration(meter.voltage_layout, VOLTAGE_LAYOUTS, label);
  const voltageReferences = array(meter.voltage_references, label, planTopology.group_count).map((entry) => {
    const reference = record(entry, label);
    exactKeys(reference, ["reference_id", "label", "phase_label", "nominal_voltage_v", "transformer_model_id", "gain_voltage", "group_keys"], label);
    const referenceId = id(reference.reference_id, label);
    const referenceLabel = string(reference.label, label);
    string(reference.phase_label, label);
    const nominalVoltage = number(reference.nominal_voltage_v, label);
    if (nominalVoltage < 1 || nominalVoltage > 600) throw new Error(`${label} response is invalid`);
    id(reference.transformer_model_id, label);
    const gain = integer(reference.gain_voltage, label);
    if (gain < 1 || gain > 65535) throw new Error(`${label} response is invalid`);
    const groupKeys2 = array(reference.group_keys, label, 14).map((key) => id(key, label));
    if (!groupKeys2.length) throw new Error(`${label} response is invalid`);
    return { reference_id: referenceId, label: referenceLabel, group_keys: groupKeys2 };
  });
  if (!voltageReferences.length || new Set(voltageReferences.map((reference) => reference.reference_id)).size !== voltageReferences.length) {
    throw new Error(`${label} response is invalid`);
  }
  const expectedGroups = Array.from({ length: planTopology.board_count }, (_2, board) => board === 0 ? ["main_1", "main_2"] : [`addon${board}_1`, `addon${board}_2`]).flat();
  const referenceGroups = voltageReferences.flatMap((reference) => reference.group_keys);
  if (referenceGroups.length !== planTopology.group_count || new Set(referenceGroups).size !== referenceGroups.length || !exactStrings([...referenceGroups].sort(), [...expectedGroups].sort())) throw new Error(`${label} response is invalid`);
  const channels = array(configuration.channels, label, 42);
  if (channels.length !== planTopology.ct_count) throw new Error(`${label} response is invalid`);
  channels.forEach((entry, index) => {
    const channel = record(entry, label);
    exactKeys(channel, ["channel", "enabled", "name", "model_id", "reporting_multiplier", "role", "voltage_reference_id", "custom_gain_ct", "custom_label", "burden_output_acknowledged"], label);
    const referenceId = id(channel.voltage_reference_id, label);
    const board = Math.floor(index / 6);
    const group = Math.floor(index % 6 / 3) + 1;
    const groupKey = board === 0 ? `main_${group}` : `addon${board}_${group}`;
    const owner = voltageReferences.find((reference) => reference.group_keys.includes(groupKey))?.reference_id;
    if (integer(channel.channel, label) !== index + 1 || ![1, 2, 4, 8].includes(number(channel.reporting_multiplier, label)) || referenceId !== owner) throw new Error(`${label} response is invalid`);
    const enabled = boolean(channel.enabled, label);
    if (!draft || channel.name !== "") string(channel.name, label);
    id(channel.model_id, label);
    const role = enumeration(channel.role, CIRCUIT_ROLES, label);
    if (enabled && role === "unused" || !enabled && role !== "unused") throw new Error(`${label} response is invalid`);
    if (channel.custom_gain_ct !== null && (integer(channel.custom_gain_ct, label) < 1 || integer(channel.custom_gain_ct, label) > 65535)) throw new Error(`${label} response is invalid`);
    if (channel.custom_label !== null) string(channel.custom_label, label);
    boolean(channel.burden_output_acknowledged, label);
  });
  const totals = totalsInventory(response.totals, label, planTopology.ct_count);
  const defaults = record(configuration.default_totals, label);
  exactKeys(defaults, ["overall", "boards"], label);
  totalOutputs(defaults.overall, label);
  const boards = array(defaults.boards, label, 7);
  if (boards.length !== (planTopology.board_count === 1 ? 0 : planTopology.board_count)) throw new Error(`${label} response is invalid`);
  boards.forEach((entry, index) => {
    const board = record(entry, label);
    exactKeys(board, ["board_index", "outputs"], label);
    if (integer(board.board_index, label) !== index) throw new Error(`${label} response is invalid`);
    totalOutputs(board.outputs, label);
  });
  const automatic = automaticSettings(configuration.automatic_totals, label);
  const candidates = array(totals.automatic_candidates, label).map((entry) => record(entry, label));
  if (!draft && automatic.some((entry) => !candidates.some((candidate) => candidate.candidate_id === entry.candidate_id))) throw new Error(`${label} response is invalid`);
  const aggregates = array(configuration.aggregates, label, 32).map((entry) => advancedTotal(entry, label, planTopology.ct_count, draft));
  const aggregateIds = new Set(aggregates.map((entry) => entry.aggregate_id));
  if (aggregateIds.size !== aggregates.length) throw new Error(`${label} response is invalid`);
  const knownAggregates = /* @__PURE__ */ new Set([...aggregateIds, ...candidates.map((entry) => entry.aggregate_id)]);
  const nativeIds = new Set(array(totals.native_sources, label, 8).map((entry) => record(entry, label).source_id));
  for (const aggregate of aggregates) for (const source of array(aggregate.sources, label, 82).map((entry) => record(entry, label))) {
    if (source.kind === "channel" && !boolean(record(channels[Number(source.channel) - 1], label).enabled, label) || source.kind === "native_total" && !nativeIds.has(source.source_id) || !draft && source.kind === "aggregate" && !knownAggregates.has(source.aggregate_id)) throw new Error(`${label} response is invalid`);
  }
  const intent = record(configuration.totals_change_intent, label);
  exactKeys(intent, ["adopt_managed_totals", "legacy_parent_decisions"], label);
  boolean(intent.adopt_managed_totals, label);
  const reviewed = /* @__PURE__ */ new Set();
  array(intent.legacy_parent_decisions, label, 32).forEach((entry) => {
    const decision = record(entry, label);
    exactKeys(decision, ["child_id", "proposed_parent_id", "accepted"], label);
    const child = id(decision.child_id, label);
    id(decision.proposed_parent_id, label);
    boolean(decision.accepted, label);
    if (reviewed.has(child)) throw new Error(`${label} response is invalid`);
    reviewed.add(child);
  });
  packageOptions$1(configuration, label, planTopology.board_count);
  boolean(configuration.multi_reference_preparation_acknowledged, label);
  return { voltageReferences, updateInterval, channels, configuration };
}
function packageOptions$1(value, label, boardCount) {
  const item = record(value, label);
  for (const key of ["power_quality", "status_fields"]) {
    const states = array(item[key], label, 7);
    if (states.length !== boardCount) throw new Error(`${label} response is invalid`);
    states.forEach((state) => boolean(state, label));
  }
  return value;
}
function ctInventory(value, label) {
  const item = record(value, label);
  exactKeys(item, ["plan_id", "source_sha256", "channels", "catalog"], label);
  string(item.plan_id, label);
  if (!SHA256.test(string(item.source_sha256, label))) throw new Error(`${label} response is invalid`);
  const channels = array(item.channels, label);
  if (channels.length < 6 || channels.length > 42 || channels.length % 6 !== 0) throw new Error(`${label} response is invalid`);
  channels.forEach((entry, index) => {
    const channel = record(entry, label);
    exactKeys(channel, ["channel", "name", "raw_gain_ct", "reporting_multiplier", "selected_model_id", "selection_verified_against_config", "address", "display_label", "stored_selection_present"], label);
    const channelNumber2 = integer(channel.channel, label);
    string(channel.name, label);
    integer(channel.raw_gain_ct, label);
    number(channel.reporting_multiplier, label);
    optionalString(channel.selected_model_id, label);
    boolean(channel.selection_verified_against_config, label);
    optionalString(channel.display_label, label);
    boolean(channel.stored_selection_present, label);
    const address = record(channel.address, label);
    exactKeys(address, ["channel", "board_index", "group_index", "phase"], label);
    const addressChannel = integer(address.channel, label);
    const boardIndex = integer(address.board_index, label);
    const groupIndex = integer(address.group_index, label);
    const phase = enumeration(address.phase, PHASES, label);
    const expectedChannel = index + 1;
    if (channelNumber2 !== expectedChannel || addressChannel !== expectedChannel || boardIndex !== Math.floor(index / 6) || groupIndex !== Math.floor(index % 6 / 3) || phase !== ["A", "B", "C"][index % 3]) throw new Error(`${label} response is invalid`);
  });
  const catalog = record(item.catalog, label);
  exactKeys(catalog, ["presets", "source_repository", "source_ref", "schema_version"], label);
  string(catalog.source_repository, label);
  string(catalog.source_ref, label);
  integer(catalog.schema_version, label);
  const presets = array(catalog.presets, label);
  if (presets.length > 64) throw new Error(`${label} response is invalid`);
  presets.forEach((entry) => {
    const preset = record(entry, label);
    exactKeys(preset, ["model_id", "label", "rated_current_a", "secondary", "default_gain_ct", "requires_burden_jumper_cut", "notes"], label);
    string(preset.model_id, label);
    string(preset.label, label);
    number(preset.rated_current_a, label);
    string(preset.secondary, label);
    if (preset.default_gain_ct !== null) integer(preset.default_gain_ct, label);
    boolean(preset.requires_burden_jumper_cut, label);
    string(preset.notes, label);
  });
  return value;
}
function transaction(value, label) {
  const item = record(value, label);
  exactKeys(item, ["purpose", "transaction_id", "state", "source_sha256", "changes", "redacted_diff", "rollback_available", "evidence", "progress", "validation_detail", "upload_progress", "aggregate_entity_mismatch", "full_meter_configuration_verified", ..."communication_failed_cs_pins" in item ? ["communication_failed_cs_pins"] : [], ..."failure" in item ? ["failure"] : []], label);
  string(item.transaction_id, label);
  enumeration(item.state, TRANSACTION_STATES, label);
  if (!SHA256.test(string(item.source_sha256, label))) throw new Error(`${label} response is invalid`);
  boolean(item.rollback_available, label);
  if (typeof item.redacted_diff !== "string") throw new Error(`${label} response is invalid`);
  enumeration(item.purpose, /* @__PURE__ */ new Set(["install_configuration", "save_calibration", "offset_preparation", "offset_finalization"]), label);
  array(item.changes, label).forEach((entry) => {
    const change = record(entry, label);
    exactKeys(change, ["key", "old_value", "new_value"], label);
    const key = string(change.key, label);
    if (!CHANGE_KEY.test(key)) throw new Error(`${label} response is invalid`);
    if (change.old_value !== null) string(change.old_value, label);
    string(change.new_value, label);
  });
  array(item.evidence, label).forEach((entry) => enumeration(entry, TRANSACTION_EVIDENCE, label));
  array(item.progress, label).forEach((entry) => enumeration(entry, TRANSACTION_PROGRESS, label));
  if (item.validation_detail !== null) {
    const detail = record(item.validation_detail, label);
    exactKeys(detail, ["code", "reported_error_count", "reported_warning_count", "error_record_count", "warning_record_count"], label);
    for (const key of ["reported_error_count", "reported_warning_count"]) if (detail[key] !== null) integer(detail[key], label);
    if (detail.code !== null) integer(detail.code, label);
    integer(detail.error_record_count, label);
    integer(detail.warning_record_count, label);
  }
  array(item.upload_progress, label).forEach((entry) => {
    const progress = record(entry, label);
    exactKeys(progress, ["stage", "percentage"], label);
    enumeration(progress.stage, JOB_STAGES, label);
    if (progress.percentage !== null) {
      const percent = integer(progress.percentage, label);
      if (percent < 0 || percent > 100) throw new Error(`${label} response is invalid`);
    }
  });
  boolean(item.aggregate_entity_mismatch, label);
  boolean(item.full_meter_configuration_verified, label);
  if ("communication_failed_cs_pins" in item) {
    const pins = array(item.communication_failed_cs_pins, label, 14).map((pin) => integer(pin, label));
    if (pins.some((pin) => pin < 0 || pin > 63) || new Set(pins).size !== pins.length || pins.length && !item.evidence.includes("meter_communication_failed")) {
      throw new Error(`${label} response is invalid`);
    }
  }
  if ("failure" in item && item.failure !== null) {
    const failure = record(item.failure, label);
    exactKeys(failure, ["stage", "reason_code", "context"], label);
    if (!TRANSACTION_FAILURE_STAGES.has(string(failure.stage, label))) throw new Error(`${label} response is invalid`);
    if (!TRANSACTION_FAILURE_REASONS.has(string(failure.reason_code, label))) throw new Error(`${label} response is invalid`);
    array(failure.context, label, 4).forEach((entry) => {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string" || typeof entry[1] !== "string") throw new Error(`${label} response is invalid`);
      const [key, value2] = entry;
      const allowed = key === "secret_name" && /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(value2) || key === "component" && value2 === "sensor.atm90e32" || key === "package" && ["power_quality", "status_fields"].includes(value2) || key === "field" && ["current", "power", "voltage", "reactive_power", "apparent_power", "power_factor", "phase_angle", "harmonic_power", "peak_current", "phase_status", "frequency_status", "update_interval"].includes(value2);
      if (!allowed) throw new Error(`${label} response is invalid`);
    });
  }
  return value;
}
function session(value, label) {
  const item = record(value, label);
  string(item.session_id, label);
  string(item.device_id, label);
  enumeration(item.state, SESSION_STATES, label);
  boolean(item.safety_acknowledged, label);
  const preflight = record(item.preflight, label);
  array(preflight.issues, label).forEach((entry) => {
    const issue = record(entry, label);
    enumeration(issue.code, PREFLIGHT_CODES, label);
    string(issue.role, label);
    string(issue.detail, label);
  });
  array(preflight.zeroed_roles, label).forEach((entry) => string(entry, label));
  if (item.entity_role_counts !== void 0) Object.values(record(item.entity_role_counts, label)).forEach((count) => {
    if (integer(count, label) < 0) throw new Error(`${label} response is invalid`);
  });
  if (item.calibration_sources !== void 0) Object.values(record(item.calibration_sources, label)).forEach((source) => enumeration(source, /* @__PURE__ */ new Set(["flash", "configuration", "unknown"]), label));
  if (item.calibration_plan !== void 0) enumeration(item.calibration_plan, /* @__PURE__ */ new Set(["standard", "full"]), label);
  if (item.configured_offset_targets !== void 0) {
    const targets = array(item.configured_offset_targets, label, 14).map((target) => {
      const pair = array(target, label, 2);
      if (pair.length !== 2) throw new Error(`${label} response is invalid`);
      return [integer(pair[0], label), integer(pair[1], label)];
    });
    if (targets.some(([board, stage]) => board < 0 || board > 6 || stage !== 1 && stage !== 2) || new Set(targets.map(([board, stage]) => `${board}:${stage}`)).size !== targets.length) throw new Error(`${label} response is invalid`);
  }
  if (item.has_pending_gain_calibration !== void 0) boolean(item.has_pending_gain_calibration, label);
  if (item.gain_recovery != null) gainRecovery(item.gain_recovery, label);
  const offsetFields = [item.offset_capability, item.offset_disposition, item.offset_boards, item.has_pending_calibration];
  if (offsetFields.every((field) => field === void 0)) return value;
  if (offsetFields.some((field) => field === void 0)) throw new Error(`${label} response is invalid`);
  const capability = record(item.offset_capability, label);
  exactKeys(capability, ["status", "repair_reason"], label);
  const capabilityStatus = enumeration(capability.status, OFFSET_CAPABILITIES, label);
  if (capabilityStatus === "invalid") string(capability.repair_reason, label);
  else if (capability.repair_reason !== null) throw new Error(`${label} response is invalid`);
  const disposition = enumeration(item.offset_disposition, OFFSET_DISPOSITIONS, label);
  const boards = array(item.offset_boards, label, 7);
  if (boards.length < 1) throw new Error(`${label} response is invalid`);
  const stageStates = [];
  boards.forEach((entry, boardIndex) => {
    const board = record(entry, label);
    exactKeys(board, ["board_index", "stages"], label);
    if (integer(board.board_index, label) !== boardIndex) throw new Error(`${label} response is invalid`);
    const stages = array(board.stages, label, 2);
    if (stages.length !== 2) throw new Error(`${label} response is invalid`);
    stages.forEach((entry2, index) => {
      const stage = record(entry2, label);
      exactKeys(stage, ["stage", "state"], label);
      if (integer(stage.stage, label) !== index + 1) throw new Error(`${label} response is invalid`);
      stageStates.push(enumeration(stage.state, OFFSET_STAGE_STATES, label));
    });
  });
  const expectedDisposition = stageStates.every((state) => state === "skipped") ? "skipped" : stageStates.every((state) => state === "completed") ? "completed" : stageStates.every((state) => state === "not_started") ? "not_started" : stageStates.some((state) => state === "partial" || state === "indeterminate") || stageStates.some((state) => state === "skipped") ? "partial" : "in_progress";
  if (disposition !== expectedDisposition) throw new Error(`${label} response is invalid`);
  boolean(item.has_pending_calibration, label);
  return value;
}
function offsetReadiness(value, label, expectedBoard, expectedStage) {
  const item = record(value, label);
  exactKeys(item, ["stage", "ready", "connection_generation", "entities", "reasons", "thresholds", "saved_offset_sources"], label);
  if (integer(item.stage, label) !== expectedStage || expectedBoard < 0 || expectedBoard > 6) throw new Error(`${label} response is invalid`);
  const ready = boolean(item.ready, label);
  const generation = integer(item.connection_generation, label);
  if (generation < 1) throw new Error(`${label} response is invalid`);
  const sourceGroups = expectedBoard === 0 ? ["main_1", "main_2"] : [`addon${expectedBoard}_1`, `addon${expectedBoard}_2`];
  const sources = array(item.saved_offset_sources, label, 2);
  if (sources.length !== 2) throw new Error(`${label} response is invalid`);
  sources.forEach((entry, index) => {
    const pair = array(entry, label, 2);
    if (pair.length !== 2 || pair[0] !== sourceGroups[index]) throw new Error(`${label} response is invalid`);
    enumeration(pair[1], /* @__PURE__ */ new Set(["flash", "configuration", "unknown"]), label);
  });
  const thresholds = record(item.thresholds, label);
  exactKeys(thresholds, ["sample_count", "zero_voltage_peak_volts", "zero_voltage_spread_volts", "zero_current_peak_amps", "zero_current_spread_amps", "voltage_present_minimum_volts", "voltage_present_spread_volts"], label);
  const sampleCount = integer(thresholds.sample_count, label);
  const zeroVoltagePeak = number(thresholds.zero_voltage_peak_volts, label);
  const zeroVoltageSpread = number(thresholds.zero_voltage_spread_volts, label);
  const zeroCurrentPeak = number(thresholds.zero_current_peak_amps, label);
  const zeroCurrentSpread = number(thresholds.zero_current_spread_amps, label);
  const voltagePresentMinimum = number(thresholds.voltage_present_minimum_volts, label);
  const voltagePresentSpread = number(thresholds.voltage_present_spread_volts, label);
  const thresholdValues = [
    zeroVoltagePeak,
    zeroVoltageSpread,
    zeroCurrentPeak,
    zeroCurrentSpread,
    voltagePresentMinimum,
    voltagePresentSpread
  ];
  if (sampleCount < 3 || sampleCount > 100 || thresholdValues.some((entry) => entry < 0) || thresholdValues[4] === 0) throw new Error(`${label} response is invalid`);
  const entities = array(item.entities, label, 12);
  const expectedRoles = /* @__PURE__ */ new Map();
  for (const groupOffset of [0, 1]) {
    const group = expectedBoard === 0 ? `main_${groupOffset + 1}` : `addon${expectedBoard}_${groupOffset + 1}`;
    for (const phase of ["a", "b", "c"]) expectedRoles.set(`${group}.voltage_${phase}`, "voltage");
    for (let offset = 1; offset <= 3; ++offset) expectedRoles.set(`ct${expectedBoard * 6 + groupOffset * 3 + offset}.current_sensor`, "current");
  }
  const disconnectedReason = "entity binding is not on the active connection generation";
  const unavailablePrefix = "fresh window unavailable: ";
  const roles2 = /* @__PURE__ */ new Set();
  const topLevelReasons = [];
  let disconnectedEntities = 0;
  entities.forEach((entry) => {
    const entity = record(entry, label);
    exactKeys(entity, ["role", "quantity", "ready", "reasons", "window"], label);
    const role = string(entity.role, label);
    const quantity = enumeration(entity.quantity, /* @__PURE__ */ new Set(["voltage", "current"]), label);
    if (roles2.has(role) || expectedRoles.get(role) !== quantity) throw new Error(`${label} response is invalid`);
    roles2.add(role);
    const entityReady = boolean(entity.ready, label);
    const reasons22 = array(entity.reasons, label, 12).map((reason) => string(reason, label));
    let expectedReasons;
    if (entity.window === null) {
      if (entityReady || reasons22.length !== 1) throw new Error(`${label} response is invalid`);
      if (reasons22[0] === disconnectedReason) ++disconnectedEntities;
      else if (!reasons22[0].startsWith(unavailablePrefix) || reasons22[0].slice(unavailablePrefix.length).trim().length === 0) {
        throw new Error(`${label} response is invalid`);
      }
      expectedReasons = reasons22;
    } else {
      const window2 = record(entity.window, label);
      exactKeys(window2, ["values", "received_at", "connection_generation", "mean", "minimum", "maximum", "absolute_peak", "absolute_spread"], label);
      const values = array(window2.values, label, sampleCount).map((entry2) => number(entry2, label));
      const receivedAt = array(window2.received_at, label, sampleCount).map((entry2) => number(entry2, label));
      const mean = number(window2.mean, label);
      const minimum = number(window2.minimum, label);
      const maximum = number(window2.maximum, label);
      const peak = number(window2.absolute_peak, label);
      const spread = number(window2.absolute_spread, label);
      const calculatedMean = values.reduce((sum, entry2) => sum + entry2, 0) / values.length;
      const windowGeneration = integer(window2.connection_generation, label);
      if (values.length !== sampleCount || receivedAt.length !== sampleCount || receivedAt.some((entry2, index) => index > 0 && entry2 <= receivedAt[index - 1]) || !close(mean, calculatedMean) || !close(minimum, Math.min(...values)) || !close(maximum, Math.max(...values)) || !close(peak, Math.max(...values.map(Math.abs))) || !close(spread, maximum - minimum)) throw new Error(`${label} response is invalid`);
      expectedReasons = [];
      if (windowGeneration !== generation) expectedReasons.push("window is from another connection generation");
      else if (quantity === "current") {
        if (peak > zeroCurrentPeak) expectedReasons.push("absolute peak exceeds zero_current_peak_amps");
        if (spread > zeroCurrentSpread) expectedReasons.push("absolute spread exceeds zero_current_spread_amps");
      } else if (expectedStage === 1) {
        if (peak > zeroVoltagePeak) expectedReasons.push("absolute peak exceeds zero_voltage_peak_volts");
        if (spread > zeroVoltageSpread) expectedReasons.push("absolute spread exceeds zero_voltage_spread_volts");
      } else {
        if (minimum < voltagePresentMinimum) expectedReasons.push("minimum is below voltage_present_minimum_volts");
        if (spread > voltagePresentSpread) expectedReasons.push("absolute spread exceeds voltage_present_spread_volts");
      }
    }
    if (!exactStrings(reasons22, expectedReasons) || entityReady !== (expectedReasons.length === 0)) throw new Error(`${label} response is invalid`);
    topLevelReasons.push(...expectedReasons.map((reason) => `${role}: ${reason}`));
  });
  const reasons2 = array(item.reasons, label, 100).map((reason) => string(reason, label));
  const connectionChangedReasons = [...topLevelReasons, "connection generation changed while collecting readiness"];
  const disconnected = disconnectedEntities === entities.length && exactStrings(reasons2, [disconnectedReason]);
  const reasonsMatch = disconnected || disconnectedEntities === 0 && (exactStrings(reasons2, topLevelReasons) || exactStrings(reasons2, connectionChangedReasons));
  const allVoltageRolesPresent = [...expectedRoles].every(([role, quantity]) => quantity !== "voltage" || roles2.has(role));
  if (!allVoltageRolesPresent || !reasonsMatch || ready !== (reasons2.length === 0)) throw new Error(`${label} response is invalid`);
  return value;
}
function signedTable(value, label) {
  const phases = array(value, label, 3);
  if (phases.length !== 3) throw new Error(`${label} response is invalid`);
  phases.forEach((entry) => {
    const pair = array(entry, label, 2);
    if (pair.length !== 2 || pair.some((value2) => {
      const result = integer(value2, label);
      return result < -32768 || result > 32767;
    })) throw new Error(`${label} response is invalid`);
  });
  return value;
}
function offsetCalibration(value, label, expectedBoard, expectedStage) {
  const item = record(value, label);
  exactKeys(item, ["state", "board_index", "stage", "expected_tables", "unfinished_group_keys", "retry_allowed", "error"], label);
  const state = enumeration(item.state, OFFSET_RESULT_STATES, label);
  if (integer(item.board_index, label) !== expectedBoard || integer(item.stage, label) !== expectedStage) throw new Error(`${label} response is invalid`);
  const groupKeys2 = expectedBoard === 0 ? ["main_1", "main_2"] : [`addon${expectedBoard}_1`, `addon${expectedBoard}_2`];
  const completed = array(item.expected_tables, label, 2).map((entry) => {
    const table = array(entry, label, 2);
    if (table.length !== 2) throw new Error(`${label} response is invalid`);
    const key = string(table[0], label);
    if (!groupKeys2.includes(key)) throw new Error(`${label} response is invalid`);
    signedTable(table[1], label);
    return key;
  });
  const unfinished = array(item.unfinished_group_keys, label, 2).map((entry) => string(entry, label));
  const all = [...completed, ...unfinished];
  const retryAllowed = boolean(item.retry_allowed, label);
  if (all.length !== 2 || new Set(all).size !== 2 || all.some((key) => !groupKeys2.includes(key))) throw new Error(`${label} response is invalid`);
  if (state === "applied_pending_restart_verification" || state === "captured_pending_configuration") {
    if (completed.length !== 2 || unfinished.length !== 0 || retryAllowed || item.error !== null) throw new Error(`${label} response is invalid`);
  } else {
    string(item.error, label);
    if (completed.length !== (state === "partial" ? 1 : 0)) throw new Error(`${label} response is invalid`);
  }
  return value;
}
function offsetInstances(value, label, maximum = 14) {
  const values = array(value, label, maximum).map((item) => string(item, label));
  if (new Set(values).size !== values.length || values.some((item) => !/^(meter_main[12]|addon[1-6]_[12])$/.test(item))) throw new Error(`${label} response is invalid`);
  return values;
}
function offsetId(value, label) {
  if (value !== null && !SERVER_ID.test(string(value, label))) throw new Error(`${label} response is invalid`);
}
function offsetPreparation(value, label) {
  const item = record(value, label);
  exactKeys(item, ["backup_available", "operation_id", "stage", "targets", "mode", "installed", "cancelled", "action_ready", "attempted", "completed"], label);
  offsetId(item.operation_id, label);
  const targets = offsetInstances(item.targets, label, 2);
  const attempted = offsetInstances(item.attempted, label, 2);
  if (item.stage !== null && item.stage !== 1 && item.stage !== 2) throw new Error(`${label} response is invalid`);
  if (item.mode !== null && item.mode !== "native" && item.mode !== "legacy") throw new Error(`${label} response is invalid`);
  for (const key of ["backup_available", "installed", "cancelled", "action_ready"]) boolean(item[key], label);
  const completed = array(item.completed, label, 28).map((entry) => {
    const pair = array(entry, label, 2);
    if (pair.length !== 2 || pair[1] !== 1 && pair[1] !== 2) throw new Error(`${label} response is invalid`);
    offsetInstances([pair[0]], label);
    return `${pair[0]}:${pair[1]}`;
  });
  if (new Set(completed).size !== completed.length || attempted.some((id2) => !targets.includes(id2)) || item.operation_id === null !== (item.stage === null) || item.operation_id === null !== (targets.length === 0) || item.operation_id === null !== (item.mode === null) || item.mode === "native" && item.installed || item.action_ready && (item.mode === null || item.cancelled || !item.backup_available || item.operation_id === null || item.mode === "legacy" && !item.installed)) throw new Error(`${label} response is invalid`);
  return value;
}
function offsetFinalization(value, label) {
  const item = record(value, label);
  exactKeys(item, ["purpose", "operation_id", "transaction_id", "stage", "board_index", "targets", "backup_available", "installed", "cancelled", "configuration_selected", "action_ready", "register_verified", "gain_verification_id", "results"], label);
  enumeration(item.purpose, /* @__PURE__ */ new Set(["offset_preparation", "offset_finalization"]), label);
  for (const key of ["operation_id", "transaction_id", "gain_verification_id"]) offsetId(item[key], label);
  const targets = offsetInstances(item.targets, label);
  for (const key of ["backup_available", "installed", "cancelled", "configuration_selected", "action_ready"]) boolean(item[key], label);
  if (item.register_verified !== false || item.stage !== null && item.stage !== 1 && item.stage !== 2 || item.board_index !== null && (integer(item.board_index, label) < 0 || item.board_index > 6) || item.board_index === null !== (item.stage === null) || item.operation_id === null !== (item.transaction_id === null) || item.operation_id === null !== (targets.length === 0) || item.purpose === "offset_preparation" !== (item.operation_id === null) || item.action_ready && (!item.installed || item.cancelled || !item.backup_available || item.operation_id === null)) throw new Error(`${label} response is invalid`);
  const results = array(item.results, label, 28).map((entry) => {
    const result = array(entry, label, 4);
    if (result.length !== 4 || result[1] !== 1 && result[1] !== 2) throw new Error(`${label} response is invalid`);
    offsetInstances([result[0]], label);
    signedTable(result[2], label);
    boolean(result[3], label);
    return `${result[0]}:${result[1]}`;
  });
  if (new Set(results).size !== results.length) throw new Error(`${label} response is invalid`);
  return value;
}
function offsetPreview(value, label, stage, board) {
  const item = record(value, label);
  const preparing = stage !== void 0;
  exactKeys(item, preparing ? ["operation_id", "stage", "targets", "backup_available", "mode", "transaction"] : ["purpose", "operation_id", "targets", "transaction"], label);
  offsetId(item.operation_id, label);
  if (item.operation_id === null) throw new Error(`${label} response is invalid`);
  const targets = offsetInstances(item.targets, label, preparing ? 2 : 14);
  if (preparing && item.mode !== "native" && item.mode !== "legacy") throw new Error(`${label} response is invalid`);
  const status = item.transaction === null ? null : transaction(item.transaction, label);
  const expected = board === 0 ? ["meter_main1", "meter_main2"] : [`addon${board}_1`, `addon${board}_2`];
  if (!targets.length || preparing && (item.stage !== stage || item.backup_available !== true || (item.mode === "native" ? item.transaction !== null : status?.purpose !== "offset_preparation") || targets.some((id2) => !expected.includes(id2))) || !preparing && (item.purpose !== "offset_finalization" || status?.purpose !== "offset_finalization")) throw new Error(`${label} response is invalid`);
  return value;
}
function stability(value, label, expectedTarget, expectedTargetId) {
  const item = record(value, label);
  const target = enumeration(item.target, /* @__PURE__ */ new Set(["voltage", "current"]), label);
  string(item.target_id, label);
  const stable = boolean(item.stable, label);
  if (target !== expectedTarget || item.target_id !== expectedTargetId) throw new Error(`${label} response is invalid`);
  const windows = array(item.windows, label, target === "voltage" ? 42 : 1);
  if (target === "voltage" ? windows.length < 3 || windows.length % 3 !== 0 : windows.length !== 1) throw new Error(`${label} response is invalid`);
  const ranges = windows.map((entry) => {
    const window2 = record(entry, label);
    const samples = array(window2.samples, label, 1).map((sample) => number(sample, label));
    if (samples.length !== 1) throw new Error(`${label} response is invalid`);
    const mean = number(window2.mean, label);
    const standardDeviation = number(window2.standard_deviation, label);
    const rangePercent = number(window2.range_percent, label);
    const expectedMean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;
    const expectedDeviation = Math.sqrt(samples.reduce((sum, sample) => sum + (sample - expectedMean) ** 2, 0) / samples.length);
    const expectedRange = 100 * (Math.max(...samples) - Math.min(...samples)) / Math.abs(expectedMean);
    if (!close(mean, expectedMean) || !close(standardDeviation, expectedDeviation) || !close(rangePercent, expectedRange)) throw new Error(`${label} response is invalid`);
    return rangePercent;
  });
  if (stable !== ranges.every((range2) => range2 <= 1)) throw new Error(`${label} response is invalid`);
  return value;
}
function gainRecovery(value, label) {
  const item = record(value, label);
  exactKeys(item, ["target", "target_id", "results"], label);
  const target = enumeration(item.target, /* @__PURE__ */ new Set(["voltage", "current"]), label);
  const targetId = id(item.target_id, label);
  const results = array(item.results, label, target === "current" ? 1 : 14).map((entry) => {
    const result = record(entry, label);
    if (target === "voltage") return calibration(entry, label, { target, groupKey: id(result.group_key, label) });
    const channels = array(result.changed_channels, label, 3).map((channel) => integer(channel, label));
    if (String(channels[0]) !== targetId || channels.some((channel) => channelGroup(channel) !== channelGroup(channels[0]))) {
      throw new Error(`${label} response is invalid`);
    }
    return calibration(entry, label, { target: "current", references: channels.map((channel) => ({ channel })) });
  });
  if (!results.some((result) => result.state !== "applied_pending_restart_verification") || new Set(results.map((result) => result.group_key)).size !== results.length) throw new Error(`${label} response is invalid`);
}
function calibration(value, label, expected) {
  const item = record(value, label);
  const state = enumeration(item.state, /* @__PURE__ */ new Set(["applied_pending_restart_verification", "result_outside_tolerance", "indeterminate"]), label);
  string(item.group_key, label);
  if (item.phase !== null) enumeration(item.phase, PHASES, label);
  const iteration = integer(item.iteration, label);
  const changed = array(item.changed_channels, label, 3).map((entry) => integer(entry, label));
  const before = array(item.before_values, label, 3);
  const after = array(item.after_values, label, 3);
  const errors = array(item.error_percent_values, label, 3);
  for (const values of [before, after, errors]) values.forEach((entry) => number(entry, label));
  const expectedGroup = expected.target === "voltage" ? expected.groupKey : channelGroup(expected.references[0].channel);
  const expectedChannels = expected.target === "voltage" ? groupChannels(expected.groupKey) : expected.references.map((item2) => item2.channel);
  const expectedPhase = expected.target === "current" && expected.references.length === 1 ? ["A", "B", "C"][(expected.references[0].channel - 1) % 3] : null;
  const retryAllowed = boolean(item.retry_allowed, label);
  if (expected.target === "voltage" && expected.reference !== void 0 && (!Number.isFinite(expected.reference) || expected.reference <= 0) || expected.target === "current" && expected.references.some(({ reference, rawReference }) => reference !== void 0 && (!Number.isFinite(reference) || reference <= 0) || rawReference !== void 0 && (!Number.isFinite(rawReference) || rawReference <= 0)) || ![1, 2, 3].includes(changed.length) || state !== "indeterminate" && before.length !== changed.length || new Set(changed).size !== changed.length || changed.some((channel) => channel < 1 || channel > 42) || iteration < 1 || iteration > 3 || item.group_key !== expectedGroup || item.phase !== expectedPhase || changed.length !== expectedChannels.length || changed.some((channel, index) => channel !== expectedChannels[index]) || (state === "indeterminate" ? after.length !== 0 || errors.length !== 0 : after.length !== changed.length || errors.length !== changed.length)) throw new Error(`${label} response is invalid`);
  if (state === "indeterminate") {
    if (item.gain_evidence !== null || retryAllowed) throw new Error(`${label} response is invalid`);
    if (item.restore_evidence != null) record(item.restore_evidence, label);
  } else {
    if (item.gain_evidence == null || item.restore_evidence !== null) throw new Error(`${label} response is invalid`);
    gainEvidence(item.gain_evidence, label, expected);
    const references = expected.target === "voltage" ? after.map(() => expected.reference) : expected.references.map((item2) => item2.reference);
    const measuredErrors = errors.map((error, index) => {
      const value2 = number(error, label);
      const reference = references[index];
      const expectedError = reference === void 0 ? value2 : 100 * Math.abs(number(after[index], label) - reference) / reference;
      if (value2 < 0 || !close(value2, expectedError)) throw new Error(`${label} response is invalid`);
      return expectedError;
    });
    const outside = Math.max(...measuredErrors) > 1;
    if (state === "result_outside_tolerance" !== outside || retryAllowed !== (outside && iteration < 3)) throw new Error(`${label} response is invalid`);
  }
  return value;
}
function channelGroup(channel) {
  const board = Math.floor((channel - 1) / 6);
  const group = Math.floor((channel - 1) % 6 / 3) + 1;
  return board === 0 ? `main_${group}` : `addon${board}_${group}`;
}
function gainEvidence(value, label, expected) {
  const evidence = record(value, label);
  const generation = integer(evidence.connection_generation, label);
  const sequence = integer(evidence.operation_sequence, label);
  const groupKey = expected.target === "voltage" ? expected.groupKey : channelGroup(expected.references[0].channel);
  const instanceId = groupKey.startsWith("main_") ? `meter_main${groupKey.slice(-1)}` : groupKey;
  if (generation < 1 || sequence < 1 || string(evidence.instance_id, label) !== instanceId) throw new Error(`${label} response is invalid`);
  const currentByPhase = expected.target === "current" ? new Map(expected.references.map((reference) => [["A", "B", "C"][(reference.channel - 1) % 3], reference])) : /* @__PURE__ */ new Map();
  const phases = array(evidence.phases, label, 3);
  if (phases.length !== 3) throw new Error(`${label} response is invalid`);
  phases.forEach((entry, index) => {
    const phase = record(entry, label);
    const phaseName = enumeration(phase.phase, PHASES, label);
    if (phaseName !== ["A", "B", "C"][index]) throw new Error(`${label} response is invalid`);
    number(phase.measured_voltage, label);
    number(phase.measured_current, label);
    const referenceVoltage = number(phase.reference_voltage, label);
    const referenceCurrent = number(phase.reference_current, label);
    const oldVoltage = integer(phase.old_voltage_gain, label);
    const newVoltage = integer(phase.new_voltage_gain, label);
    const oldCurrent = integer(phase.old_current_gain, label);
    const newCurrent = integer(phase.new_current_gain, label);
    if ([oldVoltage, newVoltage, oldCurrent, newCurrent].some((gain) => gain < 1 || gain > 65535)) throw new Error(`${label} response is invalid`);
    if (expected.target === "voltage") {
      const reference = expected.reference;
      if (referenceVoltage <= 0 || reference !== void 0 && Math.abs(referenceVoltage - reference) > Math.max(0.01, 1e-6 * Math.max(Math.abs(referenceVoltage), reference)) || Math.abs(referenceCurrent) > 1e-6 || oldCurrent !== newCurrent) throw new Error(`${label} response is invalid`);
    } else {
      const expectedCurrent = currentByPhase.get(phaseName);
      if (Math.abs(referenceVoltage) > 1e-6 || (expectedCurrent === void 0 ? Math.abs(referenceCurrent) > 1e-6 : referenceCurrent <= 0 || expectedCurrent.rawReference !== void 0 && Math.abs(referenceCurrent - expectedCurrent.rawReference) > Math.max(1e-4, 1e-6 * Math.max(Math.abs(referenceCurrent), expectedCurrent.rawReference))) || oldVoltage !== newVoltage || expectedCurrent === void 0 && oldCurrent !== newCurrent) throw new Error(`${label} response is invalid`);
    }
  });
  const mismatches = array(evidence.register_mismatch_phases, label, 3);
  mismatches.forEach((phase) => enumeration(phase, PHASES, label));
  const lines = array(evidence.matching_lines, label, 100);
  if (lines.length === 0 || lines.some((line) => typeof line !== "string") || boolean(evidence.flash_saved, label) !== true || mismatches.length !== 0 || boolean(evidence.calibration_disabled, label) !== false) throw new Error(`${label} response is invalid`);
}
function groupChannels(groupKey) {
  const match = /^(?:main_([12])|addon([1-6])_([12]))$/.exec(groupKey);
  if (!match) return [];
  const board = match[2] === void 0 ? 0 : Number(match[2]);
  const group = Number(match[1] ?? match[3]);
  const first = board * 6 + (group - 1) * 3 + 1;
  return [first, first + 1, first + 2];
}
function restart(value, label, expected) {
  const item = record(value, label);
  for (const key of ["mac", "topology_project_name", "topology_voltage_layout", "verification_id"]) string(item[key], label);
  const addonCount = integer(item.topology_addon_count, label);
  enumeration(item.topology_connection_type, CONNECTIONS$1, label);
  const generation = integer(item.connection_generation, label);
  const authority = enumeration(item.source_authority, /* @__PURE__ */ new Set(["saved_flash", "configuration"]), label);
  const sourceHandoff = boolean(item.source_handoff_available, label);
  const installed = boolean(item.source_handoff_firmware_installed, label);
  optionalString(item.source_handoff_transaction_id, label);
  const hasConfig = item.config_filename !== null || item.config_sha256 !== null;
  if (hasConfig) {
    string(item.config_filename, label);
    string(item.config_sha256, label);
    if (!CONFIGURATION.test(item.config_filename) || !SHA256.test(item.config_sha256)) throw new Error(`${label} response is invalid`);
  }
  if (item.config_filename === null !== (item.config_sha256 === null)) throw new Error(`${label} response is invalid`);
  if (!MAC.test(item.mac) || !SERVER_ID.test(item.verification_id) || generation < 1 || item.source_handoff_transaction_id !== null && !SERVER_ID.test(item.source_handoff_transaction_id) || addonCount !== expected.addon_count || item.topology_project_name !== expected.project_name || item.topology_connection_type !== expected.connection_type || item.topology_voltage_layout !== expected.voltage_layout) throw new Error(`${label} response is invalid`);
  const allowedIds = /* @__PURE__ */ new Set(["meter_main1", "meter_main2", ...Array.from({ length: addonCount }, (_2, index) => [`addon${index + 1}_1`, `addon${index + 1}_2`]).flat()]);
  const validateGroups = (field, tableField, signed) => {
    const groups = array(item[field] ?? [], label, 14);
    const seenIds = /* @__PURE__ */ new Set();
    groups.forEach((entry) => {
      const group = record(entry, label);
      exactKeys(group, ["instance_id", tableField], label);
      const instanceId = string(group.instance_id, label);
      if (!allowedIds.has(instanceId) || seenIds.has(instanceId)) throw new Error(`${label} response is invalid`);
      seenIds.add(instanceId);
      if (signed) signedTable(group[tableField], label);
      else {
        const phases = array(group[tableField], label, 3);
        if (phases.length !== 3) throw new Error(`${label} response is invalid`);
        phases.forEach((phase) => {
          const gains = array(phase, label, 2);
          if (gains.length !== 2 || gains.some((gain) => {
            const amount = integer(gain, label);
            return amount < 1 || amount > 65535;
          })) throw new Error(`${label} response is invalid`);
        });
      }
    });
    return groups.length;
  };
  const gainCount = validateGroups("groups", "phase_gains", false);
  const offsetCount = validateGroups("offset_groups", "phase_offsets", true) + validateGroups("power_offset_groups", "phase_power_offsets", true);
  if (gainCount + offsetCount < 1 || sourceHandoff && (!hasConfig || installed || item.source_handoff_transaction_id !== null || authority !== "saved_flash" || offsetCount > 0) || !sourceHandoff && hasConfig && item.source_handoff_transaction_id === null && offsetCount === 0 || installed && (!hasConfig || item.source_handoff_transaction_id === null || offsetCount > 0) || authority === "configuration" && (!installed || sourceHandoff || offsetCount > 0)) throw new Error(`${label} response is invalid`);
  return value;
}
function activeWork(value, label, expected) {
  const item = record(value, label);
  if (item.session !== null) session(item.session, label);
  if (item.transaction !== null) transaction(item.transaction, label);
  if (item.verified_calibration !== null) restart(item.verified_calibration, label, expected);
  return value;
}
function channelNumber(value) {
  const ct = integer(value, "channel");
  if (ct < 1 || ct > 42) throw new Error("Invalid CT");
  return ct;
}
function channelNames(value) {
  const seen = /* @__PURE__ */ new Set();
  for (const item of array(value, "channel names", 42)) {
    const name = record(item, "channel name");
    exactKeys(name, ["channel", "name"], "channel name");
    const ct = channelNumber(name.channel);
    if (seen.has(ct)) throw new Error("Duplicate CT");
    seen.add(ct);
    string(name.name, "name", true);
  }
}
function overview(value, deviceId) {
  const item = record(value, "meter overview");
  exactKeys(item, [
    "device_id",
    "connected",
    "connection_generation",
    "firmware_version",
    "configuration_filename",
    "last_verified_calibration_at",
    "ha_labels"
  ], "meter overview");
  if (item.device_id !== deviceId || integer(item.connection_generation, "generation") < 0) throw new Error("Wrong device");
  boolean(item.connected, "connected");
  string(item.firmware_version, "firmware", true);
  string(item.configuration_filename, "filename", true);
  const date = string(item.last_verified_calibration_at, "verified", true);
  if (date && !Number.isFinite(Date.parse(date))) throw new Error("Invalid verification date");
  channelNames(item.ha_labels);
  return value;
}
const targetKeys = ["channel", "metric", "entity_id", "old_name", "new_name", "custom_name"];
function labelPreview(value, request) {
  const item = record(value, "label preview");
  exactKeys(item, ["preview_id", "changes", "skipped", "channel_names"], "label preview");
  if (!/^[0-9a-f]{32}$/.test(id(item.preview_id, "preview"))) throw new Error("Invalid preview id");
  channelNames(item.channel_names);
  const ids = /* @__PURE__ */ new Set();
  for (const key of ["changes", "skipped"]) {
    for (const raw of array(item[key], key, 420)) {
      const row = record(raw, key);
      const ct = channelNumber(row.channel);
      const requested = request.changes.find((change) => change.channel === ct);
      if (!requested) throw new Error("Unexpected channel");
      string(row.metric, "metric");
      if (key === "skipped") {
        exactKeys(row, ["channel", "metric", "reason"], key);
        enumeration(row.reason, /* @__PURE__ */ new Set(["custom_name_preserved", "unproven_identity", "unchanged"]), "skip reason");
        continue;
      }
      exactKeys(row, targetKeys, key);
      const entity = string(row.entity_id, "entity");
      string(row.old_name, "old name");
      if (!entity.startsWith("sensor.") || ids.has(entity) || !string(row.new_name, "new name").startsWith(requested.name + " ") || boolean(row.custom_name, "custom") && !request.replace_custom_names) throw new Error("Unexpected rename");
      ids.add(entity);
    }
  }
  return value;
}
function labelResults(value, preview) {
  const item = record(value, "label results");
  exactKeys(item, ["mode", "results", "partial_failure"], "label results");
  const results = array(item.results, "results", 420);
  if (item.mode !== "home_assistant_labels" || results.length !== preview.changes.length) throw new Error("Missing rename result");
  let partial = false;
  results.forEach((raw, index) => {
    const row = record(raw, "result");
    exactKeys(row, [...targetKeys, "state", "reason"], "result");
    if (targetKeys.some((key) => row[key] !== preview.changes[index][key])) throw new Error("Unexpected rename result");
    enumeration(row.state, /* @__PURE__ */ new Set(["updated", "failed"]), "rename state");
    if (row.reason !== (row.state === "failed" ? "registry_update_failed" : null)) throw new Error("Unexpected rename status");
    partial ||= row.state === "failed";
  });
  if (partial !== item.partial_failure) throw new Error("Inconsistent rename status");
  return results;
}
class HelperApi {
  constructor(hass, entryId) {
    this.hass = hass;
    this.entryId = entryId;
    this.setupStatus = () => this.call("setup_status", (value) => setup(value, "setup_status"));
    this.listMeters = () => this.call("list_meters", (value) => {
      array(value, "list_meters").forEach((item) => device(item, "list_meters"));
      return value;
    });
    this.inspectExistingMeter = (deviceId) => this.call("inspect_existing_meter", (value) => existingInspection(value, "inspect_existing_meter"), { device_id: deviceId });
    this.getTopology = (deviceId) => this.call("get_topology", (value) => topologyResponse(value, "get_topology"), { device_id: deviceId });
    this.getCtInventory = (deviceId) => this.call("get_ct_inventory", (value) => ctInventory(value, "get_ct_inventory"), { device_id: deviceId });
    this.getMeterConfiguration = async (deviceId) => {
      const inventory = await this.call("get_meter_configuration", (value) => meterConfiguration(value, "get_meter_configuration"), { device_id: deviceId });
      const details = await this.call("get_total_details", (value) => totalDetails(value, "get_total_details", inventory), {
        device_id: deviceId,
        plan_id: inventory.plan_id,
        source_sha256: inventory.source_sha256
      });
      return { ...inventory, total_details: details };
    };
    this.getActiveWork = (deviceId, expectedTopology) => this.call("get_active_work", (value) => activeWork(value, "get_active_work", expectedTopology), { device_id: deviceId });
    this.getSession = (sessionId) => this.call("get_session", (value) => session(value, "get_session"), { session_id: sessionId });
    this.reconnectSession = (sessionId, boardIndex, stage) => this.call("reconnect_session", (value) => session(value, "reconnect_session"), {
      session_id: sessionId,
      ...boardIndex !== void 0 && stage !== void 0 ? { board_index: boardIndex, stage } : {}
    });
    this.getDiagnosticsSummary = () => this.call("get_diagnostics_summary", (value) => record(value, "get_diagnostics_summary"));
    this.setInstallerIntent = (addonCount, connectionType, firmware, packageOptions2, electricalSystem, lineFrequencyHz) => this.call("set_installer_intent", (value) => setup(value, "set_installer_intent"), {
      addon_count: addonCount,
      connection_type: connectionType,
      ...packageOptions2 ?? {},
      ...firmware && firmware.productId.length <= 160 && firmware.version.length <= 160 && FIRMWARE_PRODUCT_ID.test(firmware.productId) && ESPHOME_VERSION.test(firmware.version) ? { firmware_product_id: firmware.productId, esphome_version: firmware.version } : {},
      ...electricalSystem !== null && electricalSystem !== void 0 && lineFrequencyHz !== null && lineFrequencyHz !== void 0 ? { electrical_system: electricalSystem, line_frequency_hz: lineFrequencyHz } : {}
    });
    this.rescan = () => this.call("rescan", (value) => setup(value, "rescan"));
    this.adoptDevice = (deviceId, runtimeOnly = false) => this.call("adopt_device", (value) => {
      const item = record(value, "adopt_device");
      const configuration = string(item.configuration, "adopt_device", runtimeOnly);
      if (item.device_id !== deviceId || runtimeOnly && (configuration !== null || item.imported !== false)) {
        throw new Error("adopt_device response is invalid");
      }
      if (item.imported !== void 0) boolean(item.imported, "adopt_device");
      return value;
    }, { device_id: deviceId, ...runtimeOnly ? { runtime_only: true } : {} });
    this.previewCtConfig = (deviceId, planId, sourceSha256, changes, packageOptions2) => this.call("preview_ct_config", (value) => transaction(value, "preview_ct_config"), {
      device_id: deviceId,
      plan_id: planId,
      source_sha256: sourceSha256,
      changes,
      ...packageOptions2 ? { package_options: packageOptions2 } : {}
    });
    this.previewMeterConfiguration = (deviceId, planId, sourceSha256, configuration) => this.call("preview_meter_configuration", (value) => transaction(value, "preview_meter_configuration"), {
      device_id: deviceId,
      plan_id: planId,
      source_sha256: sourceSha256,
      configuration
    });
    this.prepareCalibration = (deviceId) => this.call("prepare_calibration", (value) => transaction(value, "prepare_calibration"), {
      device_id: deviceId
    });
    this.previewTotalGraph = (deviceId, planId, sourceSha256, configuration) => this.call("preview_total_graph", (value) => totalGraphPreview(value, "preview_total_graph", planId, sourceSha256, configuration), {
      device_id: deviceId,
      plan_id: planId,
      source_sha256: sourceSha256,
      configuration
    });
    this.getMeterOverview = (deviceId) => this.call("get_meter_overview", (value) => overview(value, deviceId), { device_id: deviceId });
    this.subscribeMeterReadings = (deviceId, callback) => this.subscribe("subscribe_meter_readings", { device_id: deviceId }, parseMeterReadings, callback);
    this.previewHaLabels = (request) => this.call("preview_ha_labels", (value) => labelPreview(value, request), { ...request });
    this.applyHaLabels = (request, preview) => this.call("set_ha_labels", (value) => labelResults(value, preview), { ...request, preview_id: preview.preview_id });
    this.setHaLabels = (deviceId, planId, sourceSha256, changes) => this.call("set_ha_labels", (value) => {
      const result = value;
      if (result.results.some((row) => row.state === "failed")) {
        throw Object.assign(new Error("Some Home Assistant names could not be saved."), { code: "partial_label_update" });
      }
      return result;
    }, {
      device_id: deviceId,
      plan_id: planId,
      source_sha256: sourceSha256,
      changes
    });
    this.transaction = (operation, deviceId, transactionId, sourceSha256) => this.call(operation, (value) => transaction(value, operation), {
      device_id: deviceId,
      transaction_id: transactionId,
      source_sha256: sourceSha256
    });
    this.applyCtConfig = (deviceId, transactionId, sourceSha256) => this.transaction("apply_ct_config", deviceId, transactionId, sourceSha256);
    this.compileCtConfig = (deviceId, transactionId, sourceSha256) => this.transaction("compile_ct_config", deviceId, transactionId, sourceSha256);
    this.installCtConfig = (deviceId, transactionId, sourceSha256) => this.transaction("install_ct_config", deviceId, transactionId, sourceSha256);
    this.abandonCtConfig = (deviceId, transactionId, sourceSha256) => this.transaction("abandon_ct_config", deviceId, transactionId, sourceSha256);
    this.rollbackCtConfig = (deviceId, transactionId, sourceSha256) => this.transaction("rollback_ct_config", deviceId, transactionId, sourceSha256);
    this.startSession = (deviceId, calibrationPlan = "full") => this.call("start_session", (value) => session(value, "start_session"), { device_id: deviceId, calibration_plan: calibrationPlan });
    this.acknowledgeSafety = (sessionId) => this.call("acknowledge_safety", (value) => session(value, "acknowledge_safety"), { session_id: sessionId, acknowledged: true });
    this.checkStability = (sessionId, target, targetId) => this.call("check_stability", (value) => stability(value, "check_stability", target, targetId), { session_id: sessionId, target, target_id: targetId });
    this.checkOffsetReadiness = (sessionId, boardIndex, stage) => this.call("check_offset_readiness", (value) => offsetReadiness(value, "check_offset_readiness", boardIndex, stage), {
      session_id: sessionId,
      board_index: boardIndex,
      stage
    });
    this.calibrateOffset = (sessionId, boardIndex, stage, preparationAcknowledged, confirmRetry) => this.call("calibrate_offset", (value) => offsetCalibration(value, "calibrate_offset", boardIndex, stage), {
      session_id: sessionId,
      board_index: boardIndex,
      stage,
      preparation_acknowledged: preparationAcknowledged,
      confirm_retry: confirmRetry
    });
    this.skipOffsetCalibration = (sessionId) => this.call("skip_offset_calibration", (value) => session(value, "skip_offset_calibration"), { session_id: sessionId });
    this.getOffsetPreparation = (sessionId) => this.call("get_offset_preparation", (value) => offsetPreparation(value, "get_offset_preparation"), { session_id: sessionId });
    this.getOffsetFinalization = (sessionId) => this.call("get_offset_finalization", (value) => offsetFinalization(value, "get_offset_finalization"), { session_id: sessionId });
    this.previewOffsetPreparation = (sessionId, boardIndex, stage, backupAcknowledged) => this.call(
      "preview_offset_preparation",
      (value) => offsetPreview(value, "preview_offset_preparation", stage, boardIndex),
      { session_id: sessionId, board_index: boardIndex, stage, backup_acknowledged: backupAcknowledged }
    );
    this.resumeOffsetCalibration = (sessionId, operationId, boardIndex, stage, preparationAcknowledged) => this.call(
      "resume_offset_calibration",
      (value) => offsetCalibration(value, "resume_offset_calibration", boardIndex, stage),
      { session_id: sessionId, operation_id: operationId, board_index: boardIndex, stage, preparation_acknowledged: preparationAcknowledged }
    );
    this.previewOffsetFinalization = (sessionId, verificationId, changes = [], packageOptions2) => this.call(
      "preview_offset_finalization",
      (value) => offsetPreview(value, "preview_offset_finalization"),
      { session_id: sessionId, ...verificationId ? { verification_id: verificationId, changes, ...packageOptions2 ? { package_options: packageOptions2 } : {} } : {} }
    );
    this.reconcileOffsetFinalization = (sessionId, operationId) => this.call(
      "reconcile_offset_finalization",
      (value) => offsetFinalization(value, "reconcile_offset_finalization"),
      { session_id: sessionId, operation_id: operationId }
    );
    this.beginOffsetCycle = (sessionId, backupAcknowledged) => this.call(
      "begin_offset_cycle",
      (value) => offsetPreparation(value, "begin_offset_cycle"),
      { session_id: sessionId, backup_acknowledged: backupAcknowledged }
    );
    this.restartAndVerifyGains = (sessionId, expectedTopology) => this.call("restart_and_verify_gains", (value) => restart(value, "restart_and_verify_gains", expectedTopology), { session_id: sessionId });
    this.calibrateVoltage = (sessionId, referenceId, referenceVoltage, confirmIteration) => {
      if (!referenceId || !Number.isFinite(referenceVoltage) || referenceVoltage < 1 || referenceVoltage > 600) return Promise.reject(new Error("calibrate_voltage reference is invalid"));
      return this.call("calibrate_voltage", (value) => {
        return array(value, "calibrate_voltage", 14).map((item) => calibration(item, "calibrate_voltage", {
          target: "voltage",
          groupKey: string(record(item, "calibrate_voltage").group_key, "calibrate_voltage"),
          reference: referenceVoltage
        }));
      }, { session_id: sessionId, reference_id: referenceId, reference_voltage: referenceVoltage, confirm_iteration: confirmIteration });
    };
    this.calibrateCurrent = (sessionId, references, confirmIteration, pendingMultipliers = []) => {
      if (references.length < 1 || references.length > 3 || new Set(references.map((item) => item.channel)).size !== references.length || new Set(references.map((item) => channelGroup(item.channel))).size !== 1 || references.some((item) => !Number.isInteger(item.channel) || item.channel < 1 || item.channel > 42 || !Number.isFinite(item.reference) || item.reference <= 0 || ![1, 2, 4, 8].includes(item.reporting_multiplier)) || pendingMultipliers.some((item) => ![1, 2, 4, 8].includes(item.reporting_multiplier))) {
        return Promise.reject(new Error("calibrate_current references are invalid"));
      }
      return this.call("calibrate_current", (value) => calibration(value, "calibrate_current", {
        target: "current",
        references: references.map((item) => ({ channel: item.channel, reference: item.reference, rawReference: item.reference / item.reporting_multiplier }))
      }), {
        session_id: sessionId,
        references,
        confirm_iteration: confirmIteration,
        pending_multipliers: pendingMultipliers
      });
    };
    this.restartAndVerify = (sessionId, expectedTopology) => this.call("restart_and_verify", (value) => restart(value, "restart_and_verify", expectedTopology), { session_id: sessionId });
    this.completeCalibrationWithoutChanges = (sessionId) => this.call("complete_calibration_without_changes", (value) => {
      const result = session(value, "complete_calibration_without_changes");
      if (result.session_id !== sessionId || result.state !== "verified" || result.has_pending_calibration !== false) {
        throw new Error("complete_calibration_without_changes response is invalid");
      }
      return result;
    }, { session_id: sessionId });
    this.previewCalibratedGains = (sessionId, verificationId, changes = [], packageOptions2) => this.call("preview_calibrated_gains", (value) => transaction(value, "preview_calibrated_gains"), {
      session_id: sessionId,
      verification_id: verificationId,
      changes,
      ...packageOptions2 ? { package_options: packageOptions2 } : {}
    });
    this.clearCalibrationFlash = (sessionId, verificationId, transactionId, expectedTopology) => this.call("clear_calibration_flash", (value) => restart(value, "clear_calibration_flash", expectedTopology), {
      session_id: sessionId,
      verification_id: verificationId,
      transaction_id: transactionId
    });
    this.cancelSession = (sessionId) => this.call("cancel_session", (value) => session(value, "cancel_session"), { session_id: sessionId });
    this.closeSession = (sessionId) => this.call("close_session", (value) => {
      const item = record(value, "close_session");
      exactKeys(item, ["session_id", "closed"], "close_session");
      string(item.session_id, "close_session");
      boolean(item.closed, "close_session");
      if (item.session_id !== sessionId || item.closed !== true) throw new Error("close_session response is invalid");
      return item;
    }, { session_id: sessionId });
    this.subscribeSetup = (callback) => this.subscribe("subscribe_setup", {}, (value) => setup(value, "subscribe_setup"), callback);
    this.subscribeConfigTransaction = (deviceId, transactionId, sourceSha256, callback) => this.subscribe("subscribe_config_transaction", {
      device_id: deviceId,
      transaction_id: transactionId,
      source_sha256: sourceSha256
    }, (value) => transaction(value, "subscribe_config_transaction"), callback);
    this.subscribeSession = (sessionId, callback) => this.subscribe("subscribe_session", { session_id: sessionId }, (value) => session(value, "subscribe_session"), callback);
  }
  static assertPublicPayload(value, transactionStatus = false, depth = 0, field = "", allowChangeKey = false, activeWork2 = false, groupedLabels = false) {
    if (depth > 8) throw new Error("payload nesting is too deep");
    if (Array.isArray(value)) {
      const limit = depth === 2 && field === "independent_overlap_warnings" ? 53 * 52 / 2 : 100;
      if (value.length > limit) throw new Error(`unsafe collection ${field || "value"} refused`);
      for (const item of value) this.assertPublicPayload(item, false, depth + 1, field);
      return;
    }
    if (typeof value === "string") {
      const multiline = value.includes("\n") || value.includes("\r");
      const limit = field === "redacted_diff" ? 32768 : 4096;
      const unsafeDiff = field === "redacted_diff" && (() => {
        let unsafe = false;
        const unchecked = value.split("\n").map((line) => {
          if (!SECRET_VALUE.test(line) && !DIFF_SECRET_VALUE.test(line)) return line;
          unsafe ||= !SAFE_REDACTED_DIFF_LINE.test(line);
          return "";
        }).join("");
        return unsafe || SECRET_VALUE.test(unchecked) || DIFF_SECRET_VALUE.test(unchecked);
      })();
      if (value.length > limit || CONTROL$1.test(value) || field !== "redacted_diff" && SECRET_VALUE.test(value) || unsafeDiff || multiline && field !== "redacted_diff" || field === "redacted_diff" && value.includes("\r")) {
        throw new Error(`unsafe string ${field || "value"} refused`);
      }
      return;
    }
    if (value === null || typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      if (key.length > 256 || PROPERTY_CONTROL.test(key)) throw new Error(`unsafe property name refused`);
      if (key.toLowerCase() === "key" && !allowChangeKey) throw new Error(`private field ${key} refused`);
      if (key.toLowerCase() !== "raw_gain_ct" && PRIVATE_FIELD.test(key)) {
        throw new Error(`private field ${key} refused`);
      }
      if (groupedLabels && depth === 0 && ["changes", "skipped", "results"].includes(key) && Array.isArray(item)) {
        if (item.length > 420) throw new Error("Too many label targets");
        for (const target of item) this.assertPublicPayload(target, false, depth + 2);
      } else if (transactionStatus && key === "changes" && Array.isArray(item)) {
        if (item.length > 100) throw new Error("unsafe collection changes refused");
        for (const change of item) this.assertPublicPayload(change, false, depth + 2, "", true);
      } else {
        this.assertPublicPayload(
          item,
          activeWork2 && depth === 0 && key === "transaction",
          depth + 1,
          key.toLowerCase()
        );
      }
    }
  }
  async call(operation, validator, data = {}) {
    const result = await this.hass.callWS({
      type: `${PREFIX}${operation}`,
      entry_id: this.entryId,
      ...data
    });
    HelperApi.assertPublicPayload(
      result,
      TRANSACTION_OPERATIONS.has(operation),
      0,
      "",
      false,
      ["get_active_work", "preview_offset_preparation", "preview_offset_finalization"].includes(operation),
      operation === "preview_ha_labels" || operation === "set_ha_labels" && "preview_id" in data
    );
    return validator(result);
  }
  subscribe(operation, data, validator, callback) {
    return this.hass.connection.subscribeMessage((message) => {
      HelperApi.assertPublicPayload(message, TRANSACTION_OPERATIONS.has(operation));
      callback(validator(message));
    }, { type: `${PREFIX}${operation}`, entry_id: this.entryId, ...data });
  }
  async listExistingMeters() {
    const candidates = [];
    let after = "";
    for (; ; ) {
      const page = await this.call("list_existing_meters", (value) => array(value, "list_existing_meters", 32).map((item) => existingDevice(item, "list_existing_meters")), after ? { after_entry_id: after } : {});
      for (const candidate of page) {
        if (candidate.entry_id <= after) throw new Error("list_existing_meters page is out of order");
        after = candidate.entry_id;
        candidates.push(candidate);
      }
      if (page.length < 32) return candidates;
    }
  }
}
const reasons = {
  unchanged: "Already named",
  unproven_identity: "Could not verify sensor identity",
  custom_name_preserved: "Kept your custom name"
};
function labelReviewStep({ request, preview, results }, busy, actions) {
  const failed = results?.filter((row) => row.state === "failed") ?? [];
  const custom = request.replace_custom_names || preview.skipped.some((row) => row.reason === "custom_name_preserved");
  return b`<section class="label-review">
    <p>Only display names change. Entity IDs, history, automation references by ID and meter firmware stay the same.</p>
    ${results ? b`<div class=${failed.length ? "error-panel" : "info-band"}
      role=${failed.length ? "alert" : "status"} tabindex="-1">
      ${results.length - failed.length} of ${results.length} names saved.
      ${failed.length ? b`<p>Could not save ${failed.map((row) => row.new_name).join(", ")}.
        Review the remaining edits before trying again.</p>` : A}
    </div>` : A}
    ${!results && custom ? b`<label class="check-row">
      <input type="checkbox" ?disabled=${busy} .checked=${request.replace_custom_names}
        @change=${(e2) => actions.review(e2.target.checked)} />
      Include existing custom names in this review</label>` : A}
    ${preview.changes.length ? b`<h2>${preview.changes.length} sensor names</h2>` : b`<p role="status">No eligible names to change.</p>`}
    <ul class="change-list">${preview.changes.map((row, i4) => b`<li>
      <strong>CT${row.channel}</strong> · ${row.old_name} → <strong>${row.new_name}</strong>
      ${row.custom_name ? " · replaces custom name" : ""}
      ${results ? results[i4]?.state === "updated" ? " · Saved" : " · Failed" : ""}
      <div><code>${row.entity_id}</code></div>
    </li>`)}</ul>
    ${preview.skipped.length ? b`<h2>Unchanged</h2>
      <ul>${preview.skipped.map((row) => b`<li>CT${row.channel} · ${row.metric.replaceAll("_", " ")} · ${reasons[row.reason]}
        ${row.metric === "amps" && row.reason === "custom_name_preserved" ? preview.channel_names.find((item) => item.channel === row.channel)?.name : A}</li>`)}</ul>` : A}
    <footer class="action-footer">
      <button class="secondary" ?disabled=${busy} @click=${actions.back}>${results ? "Return to circuits" : "Back"}</button>
      ${failed.length ? b`<button class="primary" data-action="retry-labels" ?disabled=${busy}
        @click=${() => actions.review(request.replace_custom_names)}>Review remaining names</button>` : !results && preview.changes.length ? b`<button class="primary" data-action="apply-labels" ?disabled=${busy}
          @click=${actions.apply}>${busy ? "Working…" : "Save Home Assistant names"}</button>` : A}
    </footer>
  </section>`;
}
function draftKey(user, entry, meter) {
  return user && entry && meter ? "csemh:draft:1:" + JSON.stringify([user, entry, meter]) : null;
}
function writeDraft(key, draft) {
  if (!key) return false;
  try {
    if (!draft || !draft.meter && !draft.labels.length) {
      sessionStorage.removeItem(key);
    } else {
      const json = JSON.stringify(draft, (field, value) => field.endsWith("_acknowledged") || field === "totals_change_intent" ? void 0 : value);
      sessionStorage.setItem(key, json);
    }
    return true;
  } catch {
    return false;
  }
}
function quarantineDraft({ meter, labels }) {
  if (!meter) return { labels, previous: null };
  if (typeof meter.meter?.friendly_name !== "string" || !Array.isArray(meter.channels) || meter.channels.length < 6 || meter.channels.length > 42 || meter.channels.length % 6 !== 0 || meter.channels.some((ct, index) => ct?.channel !== index + 1 || typeof ct.name !== "string" || typeof ct.role !== "string" || typeof ct.model_id !== "string")) return null;
  return { labels, previous: {
    name: meter.meter.friendly_name,
    channels: meter.channels.map(({ channel, name, role, model_id }) => ({ channel, name, role, model_id })),
    details: JSON.stringify(meter, null, 2)
  } };
}
function readDraft(key, source) {
  if (!key) return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw || raw.length > 256e3) return null;
    const item = JSON.parse(raw);
    HelperApi.assertPublicPayload(item);
    if (!/^[a-f0-9]{64}$/.test(item.source) || !Array.isArray(item.labels) || item.labels.length > 42 || item.labels.some(({ channel, name }) => !Number.isInteger(channel) || channel < 1 || channel > 42 || typeof name !== "string") || new Set(item.labels.map((x2) => x2.channel)).size !== item.labels.length) return null;
    if (item.source !== source.source_sha256) return quarantineDraft(item);
    if (item.labels.some((item2) => item2.channel > source.topology.ct_count)) return null;
    if (item.meter) {
      try {
        const base = source.configuration;
        const meter = {
          ...item.meter,
          channels: item.meter.channels.map((ct, i4) => {
            const saved = base.channels[i4];
            const unchanged = saved && ct.model_id === saved.model_id && ct.custom_gain_ct === saved.custom_gain_ct && ct.reporting_multiplier === saved.reporting_multiplier;
            return { ...ct, burden_output_acknowledged: Boolean(unchanged && saved.burden_output_acknowledged) };
          }),
          multi_reference_preparation_acknowledged: false,
          totals_change_intent: { adopt_managed_totals: false, legacy_parent_decisions: [] }
        };
        item.meter = validateDraftConfiguration(source, meter);
      } catch {
        if (!item.labels.length) return null;
        item.meter = null;
      }
    }
    return item;
  } catch {
    return null;
  }
}
function meterHome(data, open) {
  const { overview: overview2, mode, busy, blocked, authority } = data;
  const date = overview2.last_verified_calibration_at;
  const legacy = mode === "legacy_editable";
  const editable = mode === "helper_managed";
  const action = (id2, title, description, primary = false) => b`<button class=${primary ? "primary" : "secondary"} data-action=${id2}
      ?disabled=${busy || data.stale && id2 !== "live" && id2 !== "retry"} @click=${() => open(id2)}><strong>${title}</strong><span>${description}</span></button>`;
  return b`<section aria-labelledby="step-heading">
    <div class="meter-facts">
      <div class="meter-connection">
        <strong class=${overview2.connected ? "connected" : ""}>${overview2.connected ? "Connected" : "Offline"}</strong>
        ${data.channels ? b`<span>${data.channels} CTs · ${data.channels / 6} ${data.channels === 6 ? "board" : "boards"}</span>` : A}
      </div>
      <dl>
        <div><dt>Firmware</dt><dd>${overview2.firmware_version ?? "Unknown"}</dd></div>
        <div><dt>Configuration</dt><dd>${overview2.configuration_filename ?? "No linked file"}
          ${!blocked ? b`<div>${editable ? "Managed by Helper" : legacy ? "Existing configuration" : "Runtime access only"}</div>` : A}</dd></div>
        <div><dt>Last verified calibration</dt><dd>
          ${date ? b`<time datetime=${date}>${new Date(date).toLocaleString()}</time>` : authority ? "Date unknown" : "No verified date"}
          ${authority ? b`<div>${authority === "configuration" ? "Saved in configuration" : "Saved in meter flash"}</div>` : A}
        </dd></div>
      </dl>
    </div>
    ${data.meterEdits || data.nameEdits ? b`<p class="info-band" role="status">
      Unsaved in this tab · ${data.meterEdits} meter changes · ${data.nameEdits} Home Assistant name changes</p>` : A}
    ${blocked ? b`<p class="warning-band">Showing last known details. Reconnect the meter and retry to check for unfinished work.</p>` : b`<h2>Meter tasks</h2>
        ${legacy ? b`<p>Review the existing configuration before choosing to manage circuits or totals with Helper.</p>` : A}
        ${mode === "runtime_only" ? b`<p>View readings or calibrate the meter. Editing circuits and totals requires a linked configuration.</p>` : A}`}
    <div class="meter-tasks">
      ${blocked ? action("retry", "Retry connection", "Check this meter again", true) : b`
        ${editable ? action("edit-circuits", "Edit circuits", "Names, CT models and circuit roles", true) : A}
        ${action("live", "Live readings", "View power and current or identify a circuit", !editable)}
        ${action("calibrate", "Calibrate", "Use the saved meter settings")}
        ${editable ? action("totals", "Manage totals", "Review sources and formulas") : A}
        ${editable || legacy ? action(
    "configure-meter",
    legacy ? "Review existing configuration" : "Configure meter",
    legacy ? "Choose calibration only or manage with Helper" : "Electrical profile, reporting and measurements"
  ) : A}
      `}
    </div>
    <button class="secondary" data-action="choose" ?disabled=${busy} @click=${() => open("choose")}>
      ${data.devices > 1 ? "Choose another meter" : "Set up another meter"}</button>
  </section>`;
}
const meterStyles = i$5`
  .meter-home { max-width: 960px; margin: auto; overflow-wrap: anywhere; }
  .meter-home h1 { margin: 8px 0 18px; }
  .meter-home h2 { margin: 24px 0 10px; }
  .meter-facts { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 20px; }
  .meter-connection { display: flex; flex-wrap: wrap; gap: 12px; align-items: baseline; }
  .meter-connection .connected { color: var(--success); }
  .meter-connection strong::before { content: "●"; margin-right: 6px; }
  .meter-facts dl, .meter-tasks { display: grid; gap: 12px; margin: 14px 0 0; }
  .meter-facts dl { grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); border-top: 1px solid var(--border); padding-top: 12px; }
  .meter-facts dt { color: var(--muted); }
  .meter-facts dd { margin: 0; font-weight: 500; }
  .meter-tasks { grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); margin: 0 0 22px; }
  .meter-tasks button { text-align: start; display: grid; gap: 2px; padding: 14px 18px; }
  .meter-tasks strong { font-size: 1.1rem; }
  .meter-tasks span { font-weight: normal; }
  .change-list { list-style: none; padding: 0; }
  .change-list li { padding: 10px 0; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
  .label-review .action-footer { gap: 8px; }
  .label-review .action-footer button { min-width: 0; white-space: normal; }
  @media(max-width: 530px) {
    .meter-facts dl { gap: 8px; }
    .meter-facts dl > div { display: grid; grid-template-columns: 42% 1fr; gap: 6px; }
    .meter-tasks button { padding: 10px 14px; }
    .meter-tasks { gap: 8px; }
  }
`;
function generatedTotalId(name) {
  const words = name.match(/[A-Z]+(?=[A-Z][a-z]|[^a-zA-Z]|$)|[A-Z]?[a-z]+|[0-9]+/g) ?? [];
  let stem = words.map((word, index) => index === 0 ? word.toLowerCase() : `${word[0].toUpperCase()}${word.slice(1).toLowerCase()}`).join("") || "total";
  if (/^\d/.test(stem)) stem = `total${stem}`;
  return stem;
}
function generatedTotalSensorIds(name, energyMode, outputs) {
  const stem = generatedTotalId(name);
  const ids = outputs.watts || outputs.kwh ? [`${stem}Watts`] : [];
  if (outputs.amps) ids.push(`${stem}Amps`);
  if (energyMode === "bidirectional" && (outputs.watts || outputs.kwh)) {
    ids.push(`${stem}ExportWatts`);
    if (outputs.kwh) ids.push(`${stem}ExportEnergy`);
    ids.push(`${stem}ImportWatts`);
    if (outputs.kwh) ids.push(`${stem}ImportEnergy`);
  } else if (outputs.kwh && energyMode !== "none") {
    ids.push(`${stem}Energy`);
  }
  return ids;
}
function derivedParentId(aggregateId, aggregates) {
  const parents = aggregates.filter((item) => item.sources.some((source) => source.kind === "aggregate" && source.aggregate_id === aggregateId));
  if (parents.length > 1) throw new Error("A total cannot have multiple parents.");
  return parents[0]?.aggregate_id ?? null;
}
function reparentAggregate(aggregateId, parentId, aggregates) {
  if (!aggregates.some((item) => item.aggregate_id === aggregateId)) throw new Error("Unknown child total.");
  derivedParentId(aggregateId, aggregates);
  if (parentId !== null) {
    const parent = aggregates.find((item) => item.aggregate_id === parentId);
    if (!parent || parentId === aggregateId) throw new Error("Invalid parent total.");
    if (parent.measurement_method !== "direct" || parent.sources.some((source) => source.kind === "channel")) throw new Error("A parent cannot mix CTs with nested totals.");
    const seen = /* @__PURE__ */ new Set([aggregateId]);
    for (let current = parentId; current !== null; current = derivedParentId(current, aggregates)) {
      if (seen.has(current)) throw new Error("Totals cannot form a cycle.");
      seen.add(current);
    }
  }
  return aggregates.map((item) => {
    const sources = item.sources.filter((source) => source.kind !== "aggregate" || source.aggregate_id !== aggregateId);
    if (item.aggregate_id === parentId) sources.push({ kind: "aggregate", aggregate_id: aggregateId });
    return { ...item, sources };
  });
}
function sourceFormula(sources, inventory, aggregates) {
  return sources.map((source) => {
    if (source.kind === "channel") return `CT${source.channel}`;
    const label = source.kind === "native_total" ? inventory.native_sources.find((item) => item.source_id === source.source_id)?.label : aggregates.find((item) => item.aggregate_id === source.aggregate_id)?.name ?? inventory.automatic_candidates.find((item) => item.aggregate_id === source.aggregate_id)?.name;
    if (!label) throw new Error("Unknown total source.");
    return label;
  }).join(" + ");
}
function sourceLeaves(sources, inventory, aggregates, path = [], editingId = null) {
  const leaves = sources.flatMap((source) => {
    if (source.kind === "channel") return [source.channel];
    if (source.kind === "native_total") {
      const native = inventory.native_sources.find((item) => item.source_id === source.source_id);
      if (!native) throw new Error("Unknown native source; remove or replace it.");
      return native.leaf_channels;
    }
    if (path.includes(source.aggregate_id)) throw new Error("Totals cannot form a cycle.");
    const child = aggregates.find((item) => item.aggregate_id === source.aggregate_id) ?? inventory.automatic_candidates.find((item) => item.aggregate_id === source.aggregate_id);
    if (!child) throw new Error("Unknown total source; remove or replace it.");
    const channels = child.sources.filter((item) => item.kind === "channel");
    const needed = child.measurement_method === "direct" ? null : child.measurement_method === "two_ct_sum" ? 2 : 1;
    if (child.aggregate_id !== editingId && (!child.sources.length || channels.length && channels.length !== child.sources.length || needed !== null && (channels.length !== needed || channels.length !== child.sources.length))) {
      throw new Error(`Complete ${child.name}'s measurement method and sources first.`);
    }
    return sourceLeaves(child.sources, inventory, aggregates, [...path, source.aggregate_id], editingId);
  });
  if (new Set(leaves).size !== leaves.length) throw new Error("Overlapping sources count the same CT more than once.");
  return leaves;
}
const emptyTotals = {
  native_sources: [],
  automatic_candidates: [],
  automatic_totals: [],
  stale_automatic_total_settings: [],
  migration: { parent_review_required: false, legacy_parent_links: [], native_visibility_confirmation_required: false, native_visibility_resolved: false }
};
function configReview(status, configuration = null, impact = null, totals = null, unchanged = false, semantic = null) {
  const settings = status?.changes.length ? b`<table aria-label="Changed settings"><thead><tr><th>Setting</th><th>Before</th><th>After</th></tr></thead><tbody>${status.changes.map((change) => b`<tr><td>${change.key}</td><td>${change.old_value ?? "Not previously set"}</td><td>${change.new_value}</td></tr>`)}</tbody></table>` : A;
  const diff = (status?.redacted_diff || (unchanged ? "No configuration file changes." : "No reviewed configuration changes yet.")).split(/\r?\n/);
  const diffLine = (line) => {
    const kind = line.startsWith("+") ? "added" : line.startsWith("-") ? "removed" : "context";
    const prefixed = line.startsWith(" ") || line.startsWith("+") || line.startsWith("-");
    return { kind, value: prefixed ? line.slice(1) : line };
  };
  const channels = configuration?.channels ?? [];
  const pqBoards = configuration?.power_quality.flatMap((enabled, board) => enabled ? [board + 1] : []) ?? [];
  const statusBoards = configuration?.status_fields.flatMap((enabled, board) => enabled ? [board + 1] : []) ?? [];
  const formula = (aggregate) => {
    let value;
    try {
      value = sourceFormula(aggregate.sources, totals ?? emptyTotals, configuration?.aggregates ?? []);
    } catch {
      return "Source labels unavailable; refresh the configuration review.";
    }
    return aggregate.measurement_method === "one_ct_double_power" ? `2 × ${value}` : aggregate.measurement_method === "both_conductors_one_ct" ? `${value} (both conductors)` : value;
  };
  const outputs = (value) => `${value.watts ? "Public" : "Hidden"} Watts; ${value.amps ? "public" : "hidden"} Amps; ${value.kwh ? "kWh energy sensor exists" : "kWh sensor removed"}`;
  return b`
    <section class="review-region" aria-labelledby="review-heading">
      <h2 id="review-heading">Review changes</h2>
      ${unchanged ? b`<p>Review the configuration before confirming the unchanged file.</p>` : b`<p class="warning-band">Firmware edits can change entity IDs. Check dashboards, automations and energy history after installation.</p>`}
      ${semantic ?? A}
      ${settings !== A && semantic && semantic !== A ? b`<details><summary>Changed settings and technical keys</summary>
        <div class="review-table">${settings}</div></details>` : settings}
      ${configuration ? b`<details class="full-configuration"><summary>Full configuration</summary>
        <h3>Meter</h3>
        <dl class="status-list"><div><dt>Electrical profile</dt><dd>${configuration.meter.electrical_system.replaceAll("_", " ")} · ${configuration.meter.line_frequency_hz} Hz</dd></div><div><dt>Reporting interval</dt><dd>${configuration.meter.update_interval_s} seconds</dd></div><div><dt>Friendly name</dt><dd>${configuration.meter.friendly_name}</dd></div></dl>
        <h3>Voltage references</h3>
        <ul class="status-list">${configuration.meter.voltage_references.map((reference) => b`<li>${reference.label} (${reference.phase_label}): ${reference.nominal_voltage_v} V · ${reference.transformer_model_id} · ${reference.group_keys.join(", ")}</li>`)}</ul>
        ${configuration.meter.voltage_references.length > 1 ? b`<p class=${configuration.multi_reference_preparation_acknowledged ? "info-band" : "warning-band"}>Multi-reference hardware preparation: ${configuration.multi_reference_preparation_acknowledged ? "acknowledged" : "not acknowledged"}.</p>` : ""}
        <h3>Channels</h3>
        <ul class="status-list">${channels.map((channel) => b`<li>CT${channel.channel} ${channel.name}: ${channel.enabled ? `${channel.role.replaceAll("_", " ")} on ${channel.voltage_reference_id}; ${channel.model_id || "no model"} × ${channel.reporting_multiplier}` : "unused"}</li>`)}</ul>
        <h3>Default meter totals</h3>
        <ul><li>Overall meter total: ${outputs(configuration.default_totals.overall)}</li>${configuration.default_totals.boards.map((board) => b`<li>${board.board_index === 0 ? "Main Board" : `Add-on ${board.board_index}`} total: ${outputs(board.outputs)}</li>`)}</ul>
        ${totals?.automatic_totals.length ? b`<h3>Suggested circuit totals</h3><ul>${totals.automatic_totals.map((item) => b`<li>${item.candidate.name}: ${item.enabled ? outputs(item.outputs) : "Disabled"}</li>`)}</ul>` : ""}
        ${configuration.aggregates.length ? b`<h3>Advanced total hierarchy</h3><ul class="status-list">${configuration.aggregates.map((aggregate) => b`<li>${aggregate.name} = ${formula(aggregate)} · ${aggregate.measurement_method.replaceAll("_", " ")} · ${aggregate.energy_mode} energy · ${outputs(aggregate.outputs)}</li>`)}</ul>` : ""}
        ${configuration.totals_change_intent?.legacy_parent_decisions.length ? b`<h3>Legacy relationship migration</h3><ul>${configuration.totals_change_intent.legacy_parent_decisions.map((decision) => b`<li>${configuration.aggregates.find((item) => item.aggregate_id === decision.child_id)?.name ?? decision.child_id} → ${configuration.aggregates.find((item) => item.aggregate_id === decision.proposed_parent_id)?.name ?? decision.proposed_parent_id}: ${decision.accepted ? "Use this parent relationship" : "Keep totals independent"}; awaiting successful commit.</li>`)}</ul>` : ""}
        ${impact ? b`<p>${impact.public_total_entity_count} public total entities; ${impact.internal_total_sensor_count} internal total sensors. Hidden outputs can remain internal dependencies.</p>` : b`<p>Current total counts are unavailable.</p>`}
        <h3>Package and entity impact</h3>
        <dl class="status-list"><div><dt>Power quality</dt><dd>${pqBoards.length ? `Boards ${pqBoards.join(", ")} · reactive power, apparent power, and power factor for each used CT` : "Not selected"}</dd></div><div><dt>Phase status</dt><dd>${statusBoards.length ? `Boards ${statusBoards.join(", ")} · native API diagnostics, disabled by default in Home Assistant` : "Not selected"}</dd></div>${impact ? b`<div><dt>Helper-managed measurements</dt><dd>${impact.numeric_entity_count} numeric, ${impact.text_entity_count} text, ${impact.energy_entity_count} energy; ~${impact.approximate_publications_per_second.toFixed(1)} publications/sec</dd></div>` : ""}</dl>
      </details>` : ""}
      <dl class="status-list">
        <div><dt>Validation</dt><dd>${unchanged ? "Not needed" : status?.state === "validated" || status?.progress.includes("config_validated") ? "Validated" : "Pending"}</dd></div>
        <div><dt>Compile</dt><dd>${unchanged ? "Not needed" : status?.state === "compiled" || status?.progress.includes("firmware_compiled") ? "Compiled" : "Pending"}</dd></div>
        <div><dt>Install</dt><dd>${unchanged ? "Not needed" : status?.state === "install_confirmation_required" ? "Confirmation required" : status?.state ?? "Pending"}</dd></div>
      </dl>
      <details>
        <summary>Configuration differences</summary>
        <pre class="config-diff" aria-label="Configuration file diff"><code>${diff.map((line) => {
    const item = diffLine(line);
    return b`<span class=${`diff-line ${item.kind}`}>${item.value}</span>`;
  })}</code></pre>
      </details>
    </section>
  `;
}
const boardName = (board) => board ? `Add-on ${board}` : "Main Board";
const readable = (value) => value.replaceAll("_", " ");
function totalRows({ configuration: config, totals }) {
  const rows = /* @__PURE__ */ new Map();
  rows.set("overall", { name: "Overall meter total", formula: "", outputs: config.default_totals.overall });
  for (const { board_index, outputs } of config.default_totals.boards) {
    rows.set(`board:${board_index}`, { name: `${boardName(board_index)} total`, formula: "", outputs });
  }
  const enabled = totals.automatic_totals.flatMap(({ candidate, enabled: enabled2, outputs }) => enabled2 ? [{ ...candidate, outputs }] : []);
  for (const item of [...enabled, ...config.aggregates]) {
    let formula;
    try {
      formula = sourceFormula(item.sources, totals, config.aggregates);
      if (item.measurement_method === "one_ct_double_power") formula = `2 × ${formula}`;
      formula += ` · ${readable(item.role)} · ${readable(item.measurement_method)} · ${readable(item.energy_mode)}`;
    } catch {
      formula = "Source labels unavailable";
    }
    rows.set("total:" + item.aggregate_id, { name: item.name, formula, outputs: item.outputs });
  }
  return rows;
}
function reviewChanges(source, next) {
  const before = source.configuration, after = next.configuration;
  const sections = /* @__PURE__ */ new Map();
  const add = (section, text) => {
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(text);
  };
  const compare = (section, label, oldValue, newValue) => {
    if (oldValue !== newValue) add(section, `${label} · ${oldValue} → ${newValue}`);
  };
  const meter = "Meter and voltage references";
  compare(meter, "Meter name", before.meter.friendly_name, after.meter.friendly_name);
  compare(meter, "Electrical system", readable(before.meter.electrical_system), readable(after.meter.electrical_system));
  compare(meter, "Line frequency (Hz)", before.meter.line_frequency_hz, after.meter.line_frequency_hz);
  compare(meter, "Reporting interval (seconds)", before.meter.update_interval_s, after.meter.update_interval_s);
  compare(meter, "Voltage layout", readable(before.meter.voltage_layout), readable(after.meter.voltage_layout));
  const refs = (config) => new Map(config.meter.voltage_references.map((v2) => [v2.reference_id, `${v2.label} · ${v2.phase_label} · ${v2.nominal_voltage_v} V · ${v2.transformer_model_id} · gain ${v2.gain_voltage} · ${v2.group_keys.join(", ")}`]));
  const oldRefs = refs(before), newRefs = refs(after);
  for (const key of /* @__PURE__ */ new Set([...oldRefs.keys(), ...newRefs.keys()])) {
    compare(meter, "Voltage reference", oldRefs.get(key) ?? "None", newRefs.get(key) ?? "Removed");
  }
  const entities = "Home Assistant impact";
  const model = (ct) => ct.model_id === "custom" ? `${ct.custom_label ?? "Custom"} · gain ${ct.custom_gain_ct ?? "unchanged"}` : next.catalog.presets.find((p2) => p2.model_id === ct.model_id)?.label ?? (ct.model_id || "Unassigned");
  for (const ct of after.channels) {
    const old = before.channels.find((c2) => c2.channel === ct.channel);
    if (!old) continue;
    const section = `Circuits · ${boardName(Math.floor((ct.channel - 1) / 6))}`;
    const key = `CT${ct.channel}`;
    compare(section, `${key} name`, old.name, ct.name);
    compare(section, `${key} use`, old.enabled ? "Used" : "Unused", ct.enabled ? "Used" : "Unused");
    compare(section, `${key} role`, readable(old.role), readable(ct.role));
    compare(section, `${key} model`, model(old), model(ct));
    compare(section, `${key} reporting multiplier`, `×${old.reporting_multiplier}`, `×${ct.reporting_multiplier}`);
    compare(section, `${key} voltage reference`, old.voltage_reference_id, ct.voltage_reference_id);
    if (ct.enabled !== old.enabled) add(entities, `${key} · ${ct.enabled ? "Add" : "Remove"} circuit measurements`);
    else if (ct.enabled && ct.name !== old.name) add(entities, `${key} · Rename measurements from ${old.name} to ${ct.name}`);
  }
  for (const key of ["power_quality", "status_fields"]) {
    after[key].forEach((enabled, board) => {
      if (enabled === before[key][board]) return;
      const scope = `${boardName(board)} · ${key === "power_quality" ? "Power quality" : "Phase status"}`;
      add("Measurement packages", `${scope} · ${enabled ? "Enable" : "Disable"}`);
      add(entities, `${scope} · ${enabled ? "Add" : "Remove"} measurements`);
    });
  }
  const previous = totalRows(source), proposed = totalRows(next);
  let energyRisk = false;
  for (const key of /* @__PURE__ */ new Set([...previous.keys(), ...proposed.keys()])) {
    const old = previous.get(key), current = proposed.get(key);
    const name = current?.name ?? old.name;
    if (!old || !current) add("Totals", `${current ? "Add" : "Remove"} ${name} · ${(current ?? old).formula}`);
    else {
      compare("Totals", "Total name", old.name, current.name);
      compare("Totals", name, old.formula, current.formula);
      if (old.name !== current.name) add(entities, `Rename total · ${old.name} → ${current.name}`);
    }
    for (const metric of ["watts", "amps", "kwh"]) {
      if (!!old?.outputs[metric] === !!current?.outputs[metric]) continue;
      const action = current?.outputs[metric] ? "Add" : metric === "kwh" || !current ? "Remove" : "Hide";
      add(entities, `${name} · ${action} ${metric === "kwh" ? "kWh" : metric === "watts" ? "Watts" : "Amps"}`);
    }
    if (old?.outputs.kwh && (!current?.outputs.kwh || old.name !== current.name || old.formula !== current.formula)) energyRisk = true;
  }
  if (after.totals_change_intent?.adopt_managed_totals) add("Totals", "Adopt existing totals for management by Helper");
  for (const decision of after.totals_change_intent?.legacy_parent_decisions ?? []) {
    const label = (id2) => after.aggregates.find((item) => item.aggregate_id === id2)?.name ?? id2;
    add("Totals", `${label(decision.child_id)} · ${decision.accepted ? "Include in" : "Keep separate from"} ${label(decision.proposed_parent_id)}`);
  }
  const describe = (category) => b`<h3>${category}</h3><ul>
    ${sections.get(category)?.map((row) => b`<li>${row}</li>`)}</ul>`;
  if (!sections.size) return A;
  return b`<div class="review-changes">
    ${[...sections.keys()].filter((key) => key !== entities).map(describe)}
    ${sections.has(entities) ? describe(entities) : A}
    ${energyRisk ? b`<p class="warning-band">Changing an energy sensor can interrupt history or change what its statistics represent. Check the Energy dashboard after installation.</p>` : A}
  </div>`;
}
function canAdoptTotals(meter) {
  return meter.capabilities.configuration_authoritative && (meter.capabilities.reason_codes.includes("source_totals_adoptable") || meter.totals.migration.native_visibility_resolved && !meter.capabilities.reason_codes.includes("config_contract_upgrade_required"));
}
function totalsEditable(meter, capability) {
  return meter.capabilities.configuration_authoritative && (capability !== "native_totals_writable" || meter.totals.migration.native_visibility_resolved) && (meter.capabilities[capability] || meter.configuration.totals_change_intent?.adopt_managed_totals === true && canAdoptTotals(meter));
}
function legacyTotalsNotice(capabilities) {
  return b`${capabilities.reason_codes.includes("legacy_custom_totals_unmanaged") || capabilities.reason_codes.includes("legacy_generic_totals_unmanaged") ? b`<p class="warning-band">Unmanaged custom totals stay outside helper control. Recognized Watts/Amps/kWh stay unchanged until edited. Adoption creates replacement helper entities and new kWh counters; original sensors stay internal. Unresolved native defaults remain read-only. Unsupported external custom energy stays unchanged and outside the computed entity count. Review before saving.</p>` : A}`;
}
function totalsMigrationReview(meter, update, preview = null, fresh = true, readOnly = false) {
  const { configuration, totals, capabilities } = meter;
  const intent = configuration.totals_change_intent ?? { adopt_managed_totals: false, legacy_parent_decisions: [] };
  const adoptionRequired = capabilities.reason_codes.includes("totals_adoption_required");
  const writable = !readOnly && totalsEditable(meter, "managed_advanced_totals");
  const name = (id2) => configuration.aggregates.find((item) => item.aggregate_id === id2)?.name ?? totals.automatic_candidates.find((item) => item.aggregate_id === id2)?.name ?? id2;
  const available = { ...totals, automatic_candidates: totals.automatic_totals.filter((item) => item.enabled).map((item) => item.candidate) };
  return b`
    ${adoptionRequired ? b`<section class="totals-migration" aria-labelledby="totals-adoption-heading">
      <h2 id="totals-adoption-heading">Legacy read-only totals</h2>
      <p>Detected totals stay read-only until adopted. Opening this page changes no formulas, visibility, or ownership. Supported source totals can be adopted independently of unresolved native defaults.</p>
      ${canAdoptTotals(meter) && !readOnly ? b`<button class="secondary" ?disabled=${intent.adopt_managed_totals}
        @click=${() => {
    if (canAdoptTotals(meter) && !intent.adopt_managed_totals) update({ ...configuration, totals_change_intent: { ...intent, adopt_managed_totals: true } });
  }}>Adopt managed totals</button>` : !canAdoptTotals(meter) ? b`<p role="status">Adoption requires authoritative editable YAML, confirmed native visibility, and supported contract.</p>` : A}
      ${intent.adopt_managed_totals ? b`<p role="status">Adoption selected; awaiting commit. Review native visibility overrides and helper blocks before Save and validate.</p>
        ${fresh && preview ? b`<h3>Requested visibility changes versus firmware defaults</h3><p>These are requested outputs, not source-aware overrides. Review the source-aware YAML diff in Configuration review.</p><ul>${preview.graph.native_visibility.map((item) => {
    const native = totals.native_sources.find((source) => source.power_id === item.sensor_id || source.current_id === item.sensor_id || source.existing_energy_id === item.sensor_id);
    const output = native?.power_id === item.sensor_id ? "Watts" : native?.current_id === item.sensor_id ? "Amps" : "kWh";
    return b`<li>${native?.label ?? "Native total"} ${output}: ${item.internal ? "internal dependency" : "public output"}</li>`;
  })}</ul><h3>Requested helper totals</h3><ul>${preview.graph.ordered_nodes.map((node) => b`<li>${node.aggregate.name}: ${[node.power_required ? "Watts" : "", node.current_required ? "Amps" : "", node.energy_required ? "kWh" : ""].filter(Boolean).join(", ")}</li>`)}
          ${totals.native_sources.filter((source) => source.source_id !== "overall").map((source, index) => source.existing_energy_id === null && configuration.default_totals.boards.find((board) => board.board_index === index)?.outputs.kwh ? b`<li>${source.label}: kWh</li>` : A)}</ul>` : b`<p role="status">A validated total preview is required to list requested visibility and helper blocks.</p>`}
        ` : A}
    </section>` : A}
    ${legacyTotalsNotice(capabilities)}
    ${totals.migration.legacy_parent_links.length ? b`<section class="totals-migration" aria-labelledby="legacy-parent-heading">
      <h2 id="legacy-parent-heading">Legacy relationship migration</h2>
      <p>Existing totals use direct CT formulas. Old parent links were metadata only; review each relationship separately.</p>
      ${totals.migration.legacy_parent_links.map((link, index) => {
    const decision = intent.legacy_parent_decisions.find((item) => item.child_id === link.child_id && item.proposed_parent_id === link.proposed_parent_id);
    let aggregates = configuration.aggregates;
    let error = "";
    try {
      if (!configuration.aggregates.some((item) => item.aggregate_id === link.proposed_parent_id)) throw new Error("Automatic totals retain fixed CT sources. Edit a custom total hierarchy explicitly before accepting this relationship.");
      aggregates = reparentAggregate(link.child_id, link.proposed_parent_id, configuration.aggregates);
      for (const aggregate of aggregates) {
        derivedParentId(aggregate.aggregate_id, aggregates);
        sourceLeaves([{ kind: "aggregate", aggregate_id: aggregate.aggregate_id }], available, aggregates);
      }
    } catch (failure) {
      error = failure.message;
    }
    const choose = (accepted) => {
      if (!writable || accepted && (!fresh || error)) return;
      update({
        ...configuration,
        aggregates: accepted ? aggregates : configuration.aggregates.map((aggregate) => aggregate.aggregate_id === link.proposed_parent_id ? { ...aggregate, sources: aggregate.sources.filter((source) => source.kind !== "aggregate" || source.aggregate_id !== link.child_id) } : aggregate),
        totals_change_intent: { ...intent, legacy_parent_decisions: [...intent.legacy_parent_decisions.filter((item) => item.child_id !== link.child_id || item.proposed_parent_id !== link.proposed_parent_id), { ...link, accepted }] }
      });
    };
    return b`<fieldset><legend>${name(link.child_id)} → ${name(link.proposed_parent_id)}</legend>
          <p role="status">${decision ? `${decision.accepted ? "Relationship selected" : "Keep independent selected"}; awaiting successful commit.` : "Pending review"}</p>
          ${error ? b`<p id=${`legacy-link-error-${index}`}>${error}</p>` : A}
          <div class="migration-actions"><button class="secondary" ?disabled=${!writable} @click=${() => choose(false)}>Keep totals independent</button>
          <button class="secondary" ?disabled=${!writable || !fresh || Boolean(error)} aria-describedby=${error ? `legacy-link-error-${index}` : A} @click=${() => choose(true)}>Use this parent relationship</button></div>
        </fieldset>`;
  })}
    </section>` : A}`;
}
function canLeaveTransaction(status, edit = false) {
  if (!status || status.state === "previewed" || status.state === "rolled_back") return true;
  if (status.state === "verified") return !edit;
  if (status.purpose.startsWith("offset_")) return status.state === "failed";
  if (status.purpose !== "install_configuration") return false;
  return status.state === "install_confirmation_required" ? status.evidence.some((code) => ["upload_outcome_unknown", "reconnect_unavailable", "entity_mismatch", "sensor_count_mismatch", "meter_communication_failed", "persistence_failed", "source_changed"].includes(code)) : status.state === "failed" && !status.rollback_available && status.evidence.some((code) => ["persistence_failed", "upload_failed", "identity_mismatch", "topology_mismatch"].includes(code));
}
function buildInstallStep(data, actions) {
  const { purpose, status, configuration = null, impact = null, reviewBackBusy = false, correctionPending = false, pendingAction = "", legacyMigration = false, meterInventory = null, totalPreview = null, backBlockedReason = "Complete this transaction or use its recovery action before editing the configuration." } = data;
  const { apply, compile, install, rollback, back, continueFlow } = actions;
  if (!status) return b`
    <section class="step-content" aria-labelledby="step-heading">
      <div class="recovery-panel" role="status"><strong>No active review</strong><p>Return to the previous step to review the current configuration.</p></div>
      <footer class="action-footer"><button class="secondary" @click=${back}>Back</button></footer>
    </section>
  `;
  const labels = purpose === "save_calibration" ? { heading: "Save verified calibration", apply: "Write verified gains to ESPHome", compile: "Build firmware", install: "Install calibrated firmware" } : { heading: purpose === "offset_preparation" ? "Install offset preparation" : purpose === "offset_finalization" ? "Install captured offsets" : legacyMigration ? "Install reviewed helper configuration" : "Install meter configuration", apply: "Save and validate configuration", compile: "Build firmware", install: "Install on meter" };
  const state = status.state;
  const semantic = status.purpose === "install_configuration" && data.sourceMeter && meterInventory && data.sourceMeter.source_sha256 === status.source_sha256 && meterInventory.source_sha256 === status.source_sha256 && data.sourceMeter.plan_id === meterInventory.plan_id && configuration === meterInventory.configuration && !correctionPending ? reviewChanges(data.sourceMeter, meterInventory) : null;
  const unchanged = purpose === "install_configuration" && status.redacted_diff === "" && ["previewed", "verified", "failed"].includes(state) && !status.progress.includes("ota_attempted") && !status.progress.includes("firmware_compiled");
  const retryClear = purpose === "save_calibration" && state === "verified";
  const busy = Boolean(pendingAction);
  const retryableInstall = state === "install_confirmation_required" && status?.evidence.some((code) => ["upload_outcome_unknown", "reconnect_unavailable", "entity_mismatch", "sensor_count_mismatch", "meter_communication_failed", "persistence_failed", "source_changed"].includes(code)) === true;
  const uploadRejected = status.evidence.includes("upload_failed");
  const retryUpload = status.progress.includes("ota_attempted") && !status.progress.includes("ota_uploaded");
  const uploadUnknown = retryUpload && !uploadRejected;
  const deviceVerified = status.progress.includes("device_verified");
  const sourceChanged = status.evidence.includes("source_changed");
  const communicationFailure = status?.evidence.includes("meter_communication_failed") === true;
  const persistenceFailure = status?.evidence.includes("persistence_failed") === true;
  const failedPins = status?.communication_failed_cs_pins ?? [];
  const waitingForStartup = state === "reconnecting";
  const latestProgress = status?.upload_progress.slice().reverse().find((item) => item.percentage !== null) ?? status?.upload_progress.at(-1) ?? null;
  const jobProgress = pendingAction === "install" && state === "install_confirmation_required" ? null : latestProgress;
  const progressAction = waitingForStartup ? null : pendingAction === "compile" ? "Compile" : pendingAction === "install" ? "Install" : status?.upload_progress.length ? status.progress.includes("firmware_compiled") ? "Install" : "Compile" : null;
  const percentage = jobProgress?.percentage ?? null;
  const validationFailed = state === "rolled_back" && status?.evidence.includes("validation_failed");
  const failureMessage = status?.failure?.reason_code === "missing_package" ? "A required supported package is missing. Review the package selection and create a fresh review." : status?.failure?.reason_code === "unsupported_component_option" ? "The selected option is not supported by this ESPHome version. Choose a supported firmware version and review again." : status?.failure?.reason_code === "required_secret" ? "A required secret name is unresolved. Add it in ESPHome and create a fresh review." : status?.failure?.reason_code === "conflicting_managed_override" ? "A managed configuration override conflicts with the reviewed source. Restore the source or create a fresh review." : status?.failure?.reason_code === "verification_incomplete" ? "Uploaded; verification incomplete. Reconnect the meter and retry verification." : null;
  return b`
    <section class="step-content" aria-labelledby="step-heading">
      <h2>${labels.heading}</h2>
      ${purpose === "offset_preparation" ? b`<p>Installs a reviewed zero baseline for unfinished chips only. It does not calibrate. Return to the same board and stage, repeat physical preparation, then check readiness before Run.</p>` : ""}
      ${purpose === "offset_finalization" ? b`<p>Installs captured signed offsets, including zeros, with native restore disabled. Confirm configuration selection after install. This is not register readback and does not clear gain calibration.</p>` : ""}
      ${unchanged ? b`<p class="info-band" role="status">Configuration file is unchanged. Confirm to save Helper settings and continue. No firmware build or upload is needed.</p>` : ""}
      ${!unchanged ? b`<ol class="install-stages" aria-label="Installation stages">
        ${["Review", "Save and validate", "Build firmware", "Install on meter", "Verify"].map((stage, index) => b`<li aria-current=${index === (waitingForStartup || state === "verified" ? 4 : state === "install_confirmation_required" ? 3 : state === "validated" ? 2 : pendingAction === "apply" ? 1 : 0) ? "step" : "false"}>${stage}</li>`)}
      </ol>` : ""}
      <p class="info-band" role="status">${unchanged ? "Save Helper settings" : state === "previewed" ? "Review the changes before saving." : state === "validated" ? "Saved to ESPHome; not installed on the meter. Build firmware next." : state === "install_confirmation_required" ? "Firmware is ready to install." : state === "verified" ? "Changes are active on the meter." : state.replaceAll("_", " ")}</p>
      ${configReview(status, configuration, impact, meterInventory?.totals, unchanged, semantic)}
      ${meterInventory ? totalsMigrationReview(meterInventory, () => void 0, totalPreview, impact !== null, true) : ""}
      ${state === "failed" || retryableInstall ? b`
        <div class="recovery-panel" role="status">
          <strong>${sourceChanged ? "Reviewed configuration source changed" : communicationFailure ? "Meter chip communication failed" : uploadRejected ? "Firmware upload was rejected" : uploadUnknown ? "Installation outcome is unknown" : persistenceFailure ? unchanged ? "Helper settings could not be saved" : deviceVerified ? "Firmware installed; Helper data was not saved" : "Firmware uploaded; verification did not complete" : failureMessage ?? "Build or install needs attention"}</strong>
          ${sourceChanged ? b`<p>${purpose === "install_configuration" && retryableInstall ? "Restore the exact reviewed YAML in ESPHome Device Builder to retry. Back discards this install review and keeps the current YAML." : "Restore the exact reviewed YAML in ESPHome Device Builder before retrying or going Back. This review cannot verify a different source."}</p>` : communicationFailure ? b`<p>The ESP32 reconnected but could not establish SPI communication with
            ${failedPins.length ? "the meter chip(s) on CS pin(s) " + failedPins.map((pin) => "GPIO" + pin).join(", ") : "one or more meter chips (CS pin unavailable)"}.
            This is an ESP32–meter-chip link, not a Wi-Fi or Home Assistant problem.</p>
            <ol>
              <li>Power down the meter and ESP32 before touching boards or jumpers. Do not touch exposed mains wiring.</li>
              <li>Confirm the ESP32 model and firmware. Check orientation, seated and aligned header rows, bent pins, and contact.</li>
              <li>For an affected add-on, check CS jumpers for position and contact. Match board/connection defaults or configuration overrides. Check main-board CS pins too.</li>
              <li>If the model, seating, and CS assignments are correct, try a known-good ESP32 with the correct firmware.</li>
              <li>If an add-on still fails, move its CS jumper to an unused supported pin and update the configuration before rebuilding and installing. A fault that follows the GPIO points to the ESP32 or link; one that stays with the add-on points to that board or meter chip.</li>
            </ol>
            <p>Fix the hardware or configuration, power up, and Retry verification. It rechecks installed firmware without another upload.</p>
            <p>Back keeps this saved configuration for editing.</p>
          ` : uploadRejected ? b`<p>Device Builder rejected the upload. Check its details${persistenceFailure ? "; the recovery record could not be cleared" : ""}. ${state === "failed" ? "Go Back and review before trying again." : "Retry installation sends the reviewed firmware again."}</p>` : uploadUnknown ? b`<p>The upload may have reached the meter. Retry installation sends the reviewed firmware again so completion can be confirmed. The saved YAML cannot be rolled back after an OTA attempt.</p>` : persistenceFailure ? unchanged ? b`<p>No firmware was installed. Go Back, reload the configuration, and confirm again.</p>` : deviceVerified ? b`<p>The meter accepted and verified the firmware. Retry completion to save the Helper data without uploading again, or use Back to reload the installed configuration.</p>` : b`<p>The firmware upload completed, but meter verification failed and the recovery record could not be cleared. Retry verification checks the meter without uploading again.</p>` : b`<p>${status?.evidence.join(", ") || "The operation did not complete."}</p>`}
          ${status?.rollback_available ? b`<button class="danger" @click=${rollback} ?disabled=${busy}>${pendingAction === "rollback" ? "Rolling back…" : "Rollback"}</button>` : ""}
        </div>
      ` : ""}
      ${validationFailed ? b`<div class="recovery-panel" role="status"><strong>ESPHome rejected the config (code ${status?.validation_detail?.code ?? "unavailable"})</strong><p>Original config restored. Review the changes and open ESPHome Device Builder logs for the validation error.</p></div>` : ""}
      ${status?.failure ? b`<div class="recovery-panel" role="status">
        ${failureMessage && !uploadUnknown ? b`<p>${failureMessage}</p>` : b`<p>Open ESPHome Device Builder details for the failed operation.</p>`}
        ${status.failure.context.map(([key, value]) => b`<p>${key === "secret_name" ? "Required secret" : key === "component" ? "Component" : key === "field" ? "Option" : "Package"}: <code>${value}</code></p>`)}
      </div>` : ""}
      ${waitingForStartup ? b`<div class="job-progress" role="status" aria-live="polite">
        <span>Meter rebooting; waiting for startup verification.</span>
        <progress max="100" aria-label="Waiting for meter startup"></progress>
      </div>` : ""}

      ${status?.validation_detail ? b`<dl class="status-list evidence-list">
        <div><dt>Validation code</dt><dd>${status.validation_detail.code ?? "unavailable"}</dd></div>
        <div><dt>Errors</dt><dd>${status.validation_detail.error_record_count} records (${status.validation_detail.reported_error_count === null ? "unreported" : `${status.validation_detail.reported_error_count} reported`})</dd></div>
        <div><dt>Warnings</dt><dd>${status.validation_detail.warning_record_count} records (${status.validation_detail.reported_warning_count === null ? "unreported" : `${status.validation_detail.reported_warning_count} reported`})</dd></div>
      </dl>` : ""}
      ${progressAction ? b`<div class="job-progress" role="status" aria-live="polite">
        <span>${progressAction} progress: ${percentage === null ? "in progress" : `${percentage}%`}</span>
        ${percentage === null ? b`<progress max="100" aria-label="${progressAction} progress: in progress"></progress>` : b`<progress max="100" value=${percentage} aria-label="${progressAction} progress: ${percentage}%"></progress>`}
      </div>` : ""}
      <footer class="action-footer">
        <button class="secondary" @click=${back} ?disabled=${busy || reviewBackBusy || !canLeaveTransaction(status, true)} aria-describedby=${!canLeaveTransaction(status, true) ? "transaction-back-reason" : ""}>${reviewBackBusy ? "Loading…" : "Back"}</button>
      ${unchanged ? b`<div class="confirmation-actions">
        ${state === "previewed" ? b`<button class="primary" @click=${apply} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "apply" ? "Confirming…" : "Confirm unchanged configuration"}</button>` : ""}
      </div>` : b`<div class="confirmation-actions">
        ${state === "previewed" ? b`<button class="primary" @click=${apply} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "apply" ? "Applying…" : labels.apply}</button>` : ""}
        ${state === "validated" ? b`<button class="primary" @click=${compile} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "compile" ? "Compiling…" : labels.compile}</button>` : ""}
        ${state === "install_confirmation_required" || retryClear ? b`<button class="primary" @click=${install} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "install" ? retryableInstall && !retryUpload ? "Checking…" : "Installing…" : retryClear ? "Retry clearing saved flash values" : retryUpload && state === "install_confirmation_required" ? "Retry installation" : persistenceFailure && deviceVerified ? "Finish saving Helper data" : retryableInstall ? "Retry verification" : labels.install}</button>` : ""}
      </div>`}
        ${state === "verified" && !retryClear ? b`<button class="primary" data-action="continue" @click=${continueFlow} ?disabled=${busy || reviewBackBusy || correctionPending}>Continue</button>` : ""}
      </footer>
      ${!canLeaveTransaction(status, true) ? b`<p id="transaction-back-reason" class="field-help">${backBlockedReason}</p>` : ""}
    </section>
  `;
}
function freshMeasurement(m2, generation) {
  return !!m2 && !m2.stale && m2.connection_generation === generation && Number.isFinite(m2.value);
}
function stableBaseline(samples, generation) {
  const unique = [
    ...new Map(
      samples.filter((m2) => freshMeasurement(m2, generation)).map((m2) => [m2.sample_id, m2])
    ).values()
  ].slice(-3);
  if (unique.length < 3) return null;
  const values = unique.map((m2) => m2.value), mean = values.reduce((a2, b2) => a2 + b2, 0) / 3;
  return Math.max(...values) - Math.min(...values) <= Math.max(5, Math.abs(mean) * 0.05) ? mean : null;
}
function rankChanges(baseline, channels, generation) {
  return channels.flatMap((c2) => {
    const b2 = baseline.get(c2.channel);
    return b2 && freshMeasurement(c2.watts, generation) && c2.watts.sample_id !== b2.sample_id ? [{ channel: c2.channel, delta: c2.watts.value - b2.value }] : [];
  }).sort((a2, b2) => Math.abs(b2.delta) - Math.abs(a2.delta));
}
class LiveReadings extends i$2 {
  constructor() {
    super(...arguments);
    this.snapshot = null;
    this.inventory = null;
    this.ctCount = 6;
    this.writable = false;
    this.error = "";
    this.sort = "ct";
    this.stage = "idle";
    this.selected = [];
    this.name = "";
    this.history = /* @__PURE__ */ new Map();
    this.baseline = /* @__PURE__ */ new Map();
    this.generation = -1;
    this.device = "";
  }
  static {
    this.properties = {
      snapshot: { attribute: false },
      inventory: { attribute: false },
      ctCount: { type: Number },
      writable: { type: Boolean },
      error: { type: String },
      sort: { state: true },
      stage: { state: true },
      selected: { state: true },
      name: { state: true }
    };
  }
  static {
    this.styles = i$5`
    :host {
      min-width: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    * {
      box-sizing: border-box;
    }
    .overview {
      overflow: auto;
      max-height: 32rem;
      border: 1px solid #aaa;
    }
    .overview:focus-visible {
      outline: 3px solid #1976d2;
    }
    thead {
      position: sticky;
      top: 0;
      background: var(--card-background-color, #fff);
    }
    [data-guided] {
      padding: 1rem;
      border: 1px solid #888;
      border-radius: 0.5rem;
      margin: 1rem 0;
    }
    .cards {
      max-height: 18rem;
      overflow: auto;
    }
    .cards label {
      flex: 1 1 12rem;
      min-width: 0;
    }
    button,
    input,
    select {
      max-width: 100%;
    }
    button {
      min-height: 44px;
      white-space: normal;
    }
    input[type="checkbox"] {
      width: 24px;
      height: 24px;
      vertical-align: middle;
    }
    th,
    td {
      min-width: 7rem;
    }
    @media (max-width: 400px) {
      [data-guided] {
        padding: 0.5rem;
      }
      button {
        width: 100%;
        margin: 0.3rem 0;
      }
      .cards {
        max-height: 14rem;
      }
    }
    :host {
      display: block;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td,
    th {
      text-align: left;
      padding: 0.55rem;
      border-bottom: 1px solid #aaa;
    }
    button,
    input,
    select {
      font: inherit;
      padding: 0.55rem;
      margin: 0.3rem;
    }
    button {
      cursor: pointer;
    }
    .warning {
      padding: 1rem;
      border: 2px solid #b97700;
    }
    .cards {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }
    caption {
      text-align: left;
    }
    label {
      display: inline-block;
    }
    @media (max-width: 400px) {
      button { margin: 0.3rem 0; }
    }
  `;
  }
  willUpdate(changed) {
    if (!changed.has("snapshot")) return;
    const s2 = this.snapshot;
    if (!s2?.connected) {
      this.history.clear();
      this.baseline.clear();
      this.stage = "idle";
      this.selected = [];
      return;
    }
    if (s2.device_id !== this.device || s2.connection_generation !== this.generation) {
      this.generation = s2.connection_generation;
      this.device = s2.device_id;
      this.history.clear();
      this.baseline.clear();
      this.stage = "idle";
      this.selected = [];
    }
    for (const c2 of s2.channels) {
      if (freshMeasurement(c2.watts, s2.connection_generation)) {
        const h2 = this.history.get(c2.channel) ?? [];
        if (h2.at(-1)?.sample_id !== c2.watts.sample_id)
          this.history.set(c2.channel, [...h2, c2.watts].slice(-3));
      } else {
        this.history.delete(c2.channel);
      }
    }
  }
  capture() {
    const s2 = this.snapshot;
    if (!s2?.connected) return;
    this.baseline.clear();
    for (const c2 of s2.channels) {
      const value = stableBaseline(
        this.history.get(c2.channel) ?? [],
        s2.connection_generation
      );
      if (value !== null && freshMeasurement(c2.watts, s2.connection_generation))
        this.baseline.set(c2.channel, { value, sample_id: c2.watts.sample_id });
    }
    this.stage = this.baseline.size ? "switch" : "idle";
    this.selected = [];
  }
  reading(m2, unit) {
    return this.snapshot?.connected && freshMeasurement(m2, this.generation) ? `${m2.value.toFixed(2)} ${unit}` : "Unavailable / stale";
  }
  render() {
    const s2 = this.snapshot;
    const changes = s2?.connected ? rankChanges(this.baseline, s2.channels, s2.connection_generation) : [];
    const rows = Array.from(
      { length: Math.min(42, Math.max(6, this.ctCount)) },
      (_2, i4) => {
        const channel = i4 + 1, c2 = s2?.channels.find((c22) => c22.channel === channel);
        return {
          channel,
          c: c2,
          delta: changes.find((x2) => x2.channel === channel)?.delta
        };
      }
    );
    if (this.sort === "power")
      rows.sort(
        (a2, b2) => Math.abs(b2.c?.watts?.value ?? 0) - Math.abs(a2.c?.watts?.value ?? 0)
      );
    if (this.sort === "change")
      rows.sort((a2, b2) => Math.abs(b2.delta ?? 0) - Math.abs(a2.delta ?? 0));
    const ready = !!s2?.connected && s2.channels.some(
      (c2) => freshMeasurement(c2.watts, s2.connection_generation) && stableBaseline(
        this.history.get(c2.channel) ?? [],
        s2.connection_generation
      ) !== null
    );
    return b`<section aria-labelledby="live-heading">
      <h2 id="live-heading">Live circuit identification</h2>
      <p>
        Readings follow the meter's normal reporting cadence. Names are saved to
        the draft only after your confirmation.
      </p>
      ${this.error || !s2?.connected ? b`<p class="warning" role="status">
            ${this.error || (s2 ? "Meter offline." : "Connecting to meter…")}
            ${this.error || s2 ? b`<button data-retry-readings
              @click=${() => this.dispatchEvent(new CustomEvent("retry-readings"))}
            >Retry connection</button>` : ""}
          </p>` : ""}
      <div data-guided>
        <h3>Identify a circuit</h3>
        <p>
          Keep loads steady for three fresh samples, then capture a stable
          baseline.
        </p>
        <button
          data-capture
          ?disabled=${!ready || Boolean(this.error)}
          @click=${() => this.capture()}
        >
          Capture stable baseline
        </button>
        ${this.stage === "switch" ? b`<p role="status">
                Baseline captured for ${this.baseline.size} CTs. Switch the
                appliance on or off, then wait for a fresh meter sample.
              </p>
              <p class="warning" role="status">
                ${changes.length === 0 ? "Waiting for a new measurement." : Math.abs(changes[0].delta) < 10 ? "Ambiguous: no clear load change yet." : changes.length > 1 && Math.abs(changes[1].delta) >= Math.abs(changes[0].delta) * 0.8 ? "Ambiguous: multiple CTs changed similarly; inspect a possible two-pole load or other active appliances." : "Largest change highlighted by ranking; confirm the circuit yourself."}
              </p>
              <p>
                Ranked changes are suggestions; other loads can change at the
                same time. Similar changes on two CTs may be a two-pole circuit.
                Confirm each channel yourself.
              </p>
              ${changes.length ? b`<div class="cards">
                    ${changes.map(
      (c2) => b`<label
                          ><input
                            type="checkbox"
                            ?disabled=${this.selected.length >= 2 && !this.selected.includes(c2.channel)}
                            .checked=${this.selected.includes(c2.channel)}
                            @change=${(e2) => {
        const checked = e2.target.checked;
        if (!checked)
          this.selected = this.selected.filter(
            (n3) => n3 !== c2.channel
          );
        else if (this.selected.length < 2)
          this.selected = [...this.selected, c2.channel];
      }}
                          />CT${c2.channel}: ${c2.delta.toFixed(2)} W
                          change</label
                        >`
    )}
                  </div>` : b`<p role="status">
                    Waiting for fresh post-switch samples. The result may be
                    ambiguous.
                  </p>`}
              <p role="status">
                ${this.selected.length === 2 ? "Two CTs selected. Deselect one to choose a different channel." : `${this.selected.length} of 2 CTs selected.`}
              </p>
              <label
                >Circuit name
                <input
                  .value=${this.name}
                  @input=${(e2) => {
      this.name = e2.target.value;
    }}
              /></label>
              <p>
                For two selected CTs, the draft uses this name with L1 / L2
                labels. No channels are selected automatically.
              </p>
              <button
                ?disabled=${Boolean(this.error) || !this.writable || !s2?.connected || !this.selected.length || this.selected.length > 2 || !this.name.trim() || this.selected.some(
      (c2) => !changes.some((x2) => x2.channel === c2)
    )}
                @click=${() => this.dispatchEvent(
      new CustomEvent("confirm-circuits", {
        detail: {
          channels: this.selected,
          name: this.name.trim()
        },
        bubbles: true,
        composed: true
      })
    )}
              >
                Confirm selected channels and name
              </button>` : ""}
      </div>
      <label
        >Sort circuits
        <select
          .value=${this.sort}
          @change=${(e2) => {
      this.sort = e2.target.value;
    }}
        >
          <option value="ct">CT number</option>
          <option value="power">Power</option>
          <option value="change">Biggest change</option>
        </select></label
      >
      <p id="overview-hint">
        All circuits are listed below. On small screens, scroll the table
        horizontally for all measurements.
      </p>
      <div
        class="overview"
        role="region"
        aria-label="Live circuit overview"
        aria-describedby="overview-hint"
        tabindex="0"
      >
        <table>
          <caption>
            All circuits · ${s2?.connected ? "Connected" : "Offline"}
          </caption>
          <thead>
            <tr>
              <th>CT / location</th>
              <th>Name</th>
              <th>Power</th>
              <th>Current</th>
              <th>Freshness</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
      ({ channel, c: c2, delta }) => b`<tr>
                  <td>
                    CT${channel} ·
                    ${channel <= 6 ? "Main Board" : `Add-on ${Math.floor((channel - 1) / 6)}`}
                    · position ${(channel - 1) % 6 + 1}
                  </td>
                  <td>
                    ${this.inventory?.channels.find(
        (x2) => x2.channel === channel
      )?.name || "Unnamed circuit"}
                  </td>
                  <td>${this.reading(c2?.watts, "W")}</td>
                  <td>${this.reading(c2?.amps, "A")}</td>
                  <td>
                    ${c2?.watts ? `${Math.floor(c2.watts.age_seconds)}s old${freshMeasurement(c2.watts, this.generation) ? "" : " · stale"}` : "No sample"}
                  </td>
                  <td>
                    ${delta === void 0 ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(2)} W`}
                  </td>
                </tr>`
    )}
          </tbody>
        </table>
      </div>
      <button
        @click=${() => this.dispatchEvent(
      new CustomEvent("back", { bubbles: true, composed: true })
    )}
      >
        Back
      </button>
    </section>`;
  }
}
customElements.define("csem-live-readings", LiveReadings);
const readings = (s2) => new Map([
  ...s2.channels.map(
    (c2) => [`current:${c2.channel}`, c2.amps]
  ),
  ...s2.voltage_references.map(
    (v2) => [`voltage:${v2.reference_id}`, v2.volts]
  )
]);
class CalibrationLiveTracker {
  constructor() {
    this.generation = -1;
    this.device = "";
    this.fences = /* @__PURE__ */ new Map();
    this.histories = /* @__PURE__ */ new Map();
    this.receivedAt = /* @__PURE__ */ new WeakMap();
  }
  clear() {
    this.generation = -1;
    this.device = "";
    this.fences.clear();
    this.histories.clear();
  }
  observe(snapshot) {
    if (snapshot.device_id !== this.device || snapshot.connection_generation !== this.generation) {
      this.clear();
      this.generation = snapshot.connection_generation;
      this.device = snapshot.device_id;
    }
    if (!snapshot.connected) return;
    for (const [key, m2] of readings(snapshot)) {
      if (!freshMeasurement(m2, snapshot.connection_generation)) continue;
      if (!this.receivedAt.has(m2)) this.receivedAt.set(m2, performance.now());
      const h2 = this.histories.get(key) ?? [];
      if (h2.at(-1)?.sample_id !== m2.sample_id)
        this.histories.set(key, [...h2, m2].slice(-6));
    }
  }
  /** Call after the calibration request resolves, with the latest subscription snapshot. */
  markCompleted(key, snapshot) {
    if (!snapshot) return;
    this.observe(snapshot);
    this.fences.set(key, {
      generation: snapshot.connection_generation,
      sample: readings(snapshot).get(key)?.sample_id,
      completedAt: performance.now()
    });
  }
  markVoltageCompleted(groupKeys2, snapshot) {
    if (!snapshot) return;
    for (const v2 of snapshot.voltage_references) {
      if (v2.group_key && groupKeys2.includes(v2.group_key))
        this.markCompleted(`voltage:${v2.reference_id}`, snapshot);
    }
  }
  postRun(key, snapshot) {
    if (!snapshot?.connected) return void 0;
    const fence = this.fences.get(key), m2 = readings(snapshot).get(key);
    return fence && fence.generation === snapshot.connection_generation && freshMeasurement(m2, snapshot.connection_generation) && m2.sample_id !== fence.sample && m2.age_seconds * 1e3 <= (this.receivedAt.get(m2) ?? performance.now()) - fence.completedAt ? m2 : void 0;
  }
  trend(key) {
    return this.histories.get(key)?.map((m2) => m2.value) ?? [];
  }
}
function buildCalibrationVisual(input) {
  const { snapshot, tracker } = input;
  const generation = snapshot?.connection_generation ?? -1;
  const live = snapshot ? readings(snapshot) : /* @__PURE__ */ new Map();
  const group = (index) => {
    const board = Math.floor(index / 2);
    return board === 0 ? `main_${index % 2 + 1}` : `addon${board}_${index % 2 + 1}`;
  };
  const boardLabel2 = (index) => index === 0 ? "Main Board" : `Add-on ${index}`;
  const targets = input.target === "current" ? Array.from({ length: input.ctCount }, (_2, i4) => ({
    key: `current:${i4 + 1}`,
    label: `${boardLabel2(Math.floor(i4 / 6))} · CT${i4 + 1}`,
    reference: input.currentReferences?.get(i4 + 1) ?? null,
    results: [input.results.get(`current:${i4 + 1}`)].filter(
      (r2) => !!r2
    ),
    channel: i4 + 1
  })) : (input.voltageReferences ?? []).map((v2) => ({
    key: `voltage:${v2.reference_id}`,
    label: v2.label,
    reference: input.voltageValues?.get(v2.reference_id) ?? null,
    results: v2.group_keys.flatMap((g2) => {
      const r2 = input.results.get(`voltage:${g2}`);
      return r2 ? [r2] : [];
    }),
    channel: 0
  }));
  const state = (key, results) => input.skipped?.has(key) ? "skipped" : input.unchanged?.has(key) ? "unchanged" : results.some(
    (r2) => r2.state !== "applied_pending_restart_verification"
  ) ? "failed" : results.length ? input.verified?.has(key) || input.target === "voltage" && results.every((r2) => input.verified?.has(`voltage:${r2.group_key}`)) ? "calibrated" : "pending verification" : "remaining";
  const measurements = targets.map((t2) => {
    const reference = input.voltageReferences?.find(
      (v2) => `voltage:${v2.reference_id}` === t2.key
    );
    const source = snapshot?.voltage_references.find(
      (v2) => v2.group_key !== void 0 && reference?.group_keys.includes(v2.group_key) && v2.phase === "A"
    );
    const r2 = input.target === "voltage" ? t2.results.find((r22) => r22.group_key === source?.group_key) : t2.results[0];
    const index = input.target === "current" ? r2?.changed_channels.indexOf(t2.channel) ?? -1 : source ? 0 : -1;
    const sampleKey = input.target === "voltage" && source ? `voltage:${source.reference_id}` : t2.key;
    return {
      label: t2.label,
      unit: input.target === "current" ? "A" : "V",
      live: live.get(sampleKey) ?? null,
      reference: t2.reference,
      ...r2 && index >= 0 ? { before: r2.before_values[index], predicted: r2.after_values[index] } : {},
      ...tracker.postRun(sampleKey, snapshot) ? { postRun: tracker.postRun(sampleKey, snapshot) } : {},
      trend: tracker.trend(sampleKey)
    };
  });
  const progress = input.target === "current" ? targets.map((t2) => ({ label: t2.label, state: state(t2.key, t2.results) })) : Array.from({ length: Math.ceil(input.ctCount / 3) }, (_2, i4) => {
    const key = group(i4), r2 = input.results.get(`voltage:${key}`);
    const reference = input.voltageReferences?.find(
      (v2) => v2.group_keys.includes(key)
    );
    return {
      label: `${boardLabel2(Math.floor(i4 / 2))} · voltage group ${i4 % 2 + 1}${reference ? ` · ${reference.label}` : ""}`,
      state: state(
        `voltage:${reference?.reference_id ?? key}`,
        r2 ? [r2] : []
      )
    };
  });
  return {
    connectionGeneration: generation,
    connected: snapshot?.connected ?? false,
    measurements,
    progress
  };
}
function visualCalibration(context) {
  if (!context) return A;
  const number2 = (v2, u2) => v2 === void 0 || v2 === null || !Number.isFinite(v2) ? "Unavailable" : `${v2.toFixed(2)} ${u2}`;
  const fresh = (m2) => !!m2 && context.connected && !m2.stale && m2.connection_generation === context.connectionGeneration;
  return b`<section
    class="measurement-evidence"
    aria-label="Live calibration comparison"
  >
    ${context.measurements?.length ? b`<h3>Live measurement comparison</h3>` : A}
    ${context.measurements?.length && !context.connected ? b`<p role="status">
          Meter offline. Fresh measurements unavailable.
        </p>` : A}${context.measurements?.map((m2) => {
    const available = fresh(m2.live), delta = available && m2.reference !== null ? m2.live.value - m2.reference : null;
    return b`<article>
        <h4>${m2.label}</h4>
        <dl>
          <div>
            <dt>Live measured</dt>
            <dd>
              ${available ? number2(m2.live.value, m2.unit) : "Unavailable / stale"}
            </dd>
          </div>
          <div>
            <dt>Trusted reference</dt>
            <dd>${number2(m2.reference, m2.unit)}</dd>
          </div>
          <div>
            <dt>Difference</dt>
            <dd>
              ${delta === null ? "Unavailable" : `${number2(delta, m2.unit)}${m2.reference ? ` (${(delta / m2.reference * 100).toFixed(2)}%)` : ""}`}
            </dd>
          </div>
          <div>
            <dt>Stability trend · oldest to newest</dt>
            <dd>
              ${m2.trend?.length ? m2.trend.map((v2) => number2(v2, m2.unit)).join(" → ") : "Waiting for fresh samples"}
            </dd>
          </div>
          <div>
            <dt>Before calibration</dt>
            <dd>${number2(m2.before, m2.unit)}</dd>
          </div>
          <div>
            <dt>Predicted from gain change</dt>
            <dd>${number2(m2.predicted, m2.unit)}</dd>
          </div>
          <div>
            <dt>Measured after run</dt>
            <dd>
              ${fresh(m2.postRun) ? number2(m2.postRun.value, m2.unit) : "Not verified by a fresh post-run sample"}
            </dd>
          </div>
        </dl>
      </article>`;
  })}${context.progress?.length ? b`<details><summary>Calibration across boards ·
            ${context.progress.filter((p2) => p2.state === "remaining").length}
            remaining ·
            ${context.progress.filter((p2) => p2.state === "pending verification").length}
            pending verification
          </summary>
          <ul>
            ${context.progress.map(
    (p2) => b`<li>${p2.label}: ${p2.state}</li>`
  )}
          </ul></details>` : A}
  </section>`;
}
const retryDelays = [2e3, 5e3, 15e3];
class ReadingsFeed {
  constructor(update) {
    this.update = update;
    this.tracker = new CalibrationLiveTracker();
    this.snapshot = null;
    this.error = "";
    this.device = null;
    this.scope = 0;
    this.autoRetry = false;
    this.generation = -1;
  }
  stop() {
    ++this.scope;
    this.device = null;
    this.snapshot = null;
    this.error = "";
    this.generation = -1;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.retryTimer);
    this.retryTimer = void 0;
    this.tracker.clear();
    try {
      this.unsubscribe?.();
    } catch {
    }
    delete this.unsubscribe;
  }
  sync(api, device2, autoRetry) {
    if (device2 === this.device && api && autoRetry === this.autoRetry) return;
    if (!api || !device2) return this.stop();
    this.start(api, device2, autoRetry, 0);
  }
  start(api, device2, autoRetry, attempt) {
    this.stop();
    this.autoRetry = autoRetry;
    this.device = device2;
    const current = this.scope;
    const retry = () => {
      const delay = retryDelays[attempt];
      if (!autoRetry || delay === void 0 || this.retryTimer !== void 0) return;
      this.retryTimer = window.setTimeout(() => {
        if (this.scope !== current) return;
        this.start(api, device2, true, attempt + 1);
        this.update();
      }, delay);
    };
    const stale = () => {
      if (this.scope !== current) return;
      this.error = "Readings interrupted.";
      this.snapshot = null;
      this.tracker.clear();
      retry();
      this.update();
    };
    this.timer = window.setTimeout(stale, 8e3);
    void api.subscribeMeterReadings(device2, (value) => {
      if (this.scope !== current || value.device_id !== device2 || value.connection_generation < this.generation) return;
      this.generation = value.connection_generation;
      this.error = "";
      this.snapshot = value;
      if (value.connected) {
        window.clearTimeout(this.retryTimer);
        this.retryTimer = void 0;
        attempt = 0;
        this.tracker.observe(value);
      } else {
        this.tracker.clear();
        retry();
      }
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(stale, 5e3);
      this.update();
    }).then((unsubscribe) => {
      if (this.scope !== current) unsubscribe();
      else this.unsubscribe = unsubscribe;
    }).catch(() => {
      if (this.scope !== current) return;
      window.clearTimeout(this.timer);
      this.error = "Readings unavailable.";
      this.snapshot = null;
      this.tracker.clear();
      retry();
      this.update();
    });
  }
}
function calibrationPlanStep(selected, choose, back, runtimeOnly, busy, proceed = () => void 0, visual) {
  return b`<section class="step-content" aria-labelledby="calibration-plan-heading" aria-busy=${busy ? "true" : "false"}>
    <h2 id="calibration-plan-heading">Choose calibration</h2>${visualCalibration(visual)}
    <p>Choose whether to keep existing calibration or calibrate selected measurements.</p>
    ${runtimeOnly ? b`<section class="info-band" aria-label="Runtime-only capabilities">
      <strong>Meter connected to Home Assistant.</strong>
      <p>ESPHome source editing is unavailable.</p>
      <p>This helper cannot change circuit names, CT models, roles, multipliers, entities, or totals in this mode.</p>
      <p>Calibration is saved in meter flash. A later firmware install may replace it.</p>
      <p>When available, import the meter into ESPHome Device Builder to edit its configuration.</p>
      <p>Current calibration requires a reporting multiplier because authoritative CT inventory is unavailable.</p>
    </section>` : ""}
    <fieldset class="name-mode" ?disabled=${busy}><legend>Calibration plan</legend>
      <label><input type="radio" name="calibration-plan" value="keep_existing" .checked=${selected === "keep_existing"} @change=${() => choose("keep_existing")}> Keep existing calibration</label>
      <label><input type="radio" name="calibration-plan" value="standard" .checked=${selected === "standard"} @change=${() => choose("standard")}> Calibrate voltage and current</label>
      <details ?open=${selected === "full"}><summary>Advanced calibration</summary><label><input type="radio" name="calibration-plan" value="full" .checked=${selected === "full"} @change=${() => choose("full")}> Include offset calibration</label></details>
    </fieldset>
    ${busy ? b`<p role="status"><span class="loading-spinner" aria-hidden="true"></span>Loading calibration…</p>` : ""}
    <footer class="action-footer"><button class="secondary" ?disabled=${busy} @click=${back}>Back</button><button class="primary" data-action="start-calibration" ?disabled=${busy || !selected} @click=${proceed}>${busy ? "Loading calibration..." : selected === "keep_existing" ? "Continue with existing calibration" : "Continue to calibration"}</button></footer>
  </section>`;
}
const t = { ATTRIBUTE: 1, CHILD: 2, PROPERTY: 3, BOOLEAN_ATTRIBUTE: 4 }, e = (t2) => (...e2) => ({ _$litDirective$: t2, values: e2 });
let i$1 = class i2 {
  constructor(t2) {
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AT(t2, e2, i4) {
    this._$Ct = t2, this._$AM = e2, this._$Ci = i4;
  }
  _$AS(t2, e2) {
    return this.update(t2, e2);
  }
  update(t2, e2) {
    return this.render(...e2);
  }
};
const n$2 = (o2) => null === o2 || "object" != typeof o2 && "function" != typeof o2, r$1 = (o2) => void 0 === o2.strings, m$1 = {}, p = (o2, t2 = m$1) => o2._$AH = t2;
const l = e(class extends i$1 {
  constructor(r2) {
    if (super(r2), r2.type !== t.PROPERTY && r2.type !== t.ATTRIBUTE && r2.type !== t.BOOLEAN_ATTRIBUTE) throw Error("The `live` directive is not allowed on child or event bindings");
    if (!r$1(r2)) throw Error("`live` bindings can only contain a single expression");
  }
  render(r2) {
    return r2;
  }
  update(i4, [t$12]) {
    if (t$12 === E || t$12 === A) return t$12;
    const o2 = i4.element, l2 = i4.name;
    if (i4.type === t.PROPERTY) {
      if (t$12 === o2[l2]) return E;
    } else if (i4.type === t.BOOLEAN_ATTRIBUTE) {
      if (!!t$12 === o2.hasAttribute(l2)) return E;
    } else if (i4.type === t.ATTRIBUTE && o2.getAttribute(l2) === t$12 + "") return E;
    return p(i4), t$12;
  }
});
const moveTab = (event, index) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const tab = event.currentTarget;
  const tabs = [...tab.parentElement?.querySelectorAll('[role="tab"]') ?? []];
  const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (forward ? 1 : tabs.length - 1)) % tabs.length;
  tabs[next]?.click();
  tabs[next]?.focus();
};
function confirmTotalOutputRemoval(label, published, enabled) {
  return enabled || !published || window.confirm(
    `${label} is enabled in the saved meter configuration. Turning it off removes it after installation and may affect Home Assistant dashboards, automations, or Energy settings. Continue?`
  );
}
const range = (channels) => channels.length ? `CT${channels[0]}–CT${channels.at(-1)}` : "No CTs";
function defaultTotalsSection(configuration, totals, readable2, writable, update, graphState = "ready", reasonCodes = [], existingConfiguration = null) {
  if (!readable2) return b`<section class="default-totals" aria-labelledby="default-totals-heading"><h2 id="default-totals-heading">Default meter totals</h2><p class="info-band" role="status">Native default totals are unavailable for this configuration.</p></section>`;
  const custom = totals.native_sources.filter((source) => reasonCodes.includes(`native_total_custom_formula:${source.source_id}`));
  const overall = totals.native_sources.find((source) => source.source_id === "overall" && !custom.includes(source));
  const boards = totals.native_sources.filter((source) => source.source_id !== "overall");
  const patch = (outputs, boardIndex) => update({
    ...configuration,
    default_totals: boardIndex === void 0 ? { ...configuration.default_totals, overall: outputs } : { ...configuration.default_totals, boards: configuration.default_totals.boards.map((board) => board.board_index === boardIndex ? { ...board, outputs } : board) }
  });
  const control = (label, checked, onChange, published) => b`<label class="default-total-control"><input type="checkbox" role="switch" aria-label=${label} .checked=${checked} ?disabled=${!writable}
    @change=${(event) => {
    const input = event.target;
    if (!writable || !confirmTotalOutputRemoval(label, published, input.checked)) {
      input.checked = checked;
      return;
    }
    onChange(input.checked);
  }} />${label.replace(/.* (Watts|Amps|kWh)$/, "$1")}</label>`;
  const boardFormula = boards.map((source) => source.label).join(" + ");
  const boardRanges = boards.map((source) => range(source.leaf_channels)).join(" + ");
  const visibilityUnresolved = !totals.migration.native_visibility_resolved;
  return b`<section class="default-totals" aria-labelledby="default-totals-heading">
    <h2 id="default-totals-heading">Default meter totals</h2>
    ${custom.map((source) => b`<p class="info-band" role="status">${source.label} uses a custom formula. Edit recognized circuits in Advanced totals. Other formulas require ESPHome Device Builder.</p>`)}
    ${visibilityUnresolved ? b`<p class="info-band" role="status">Native visibility is unconfirmed; controls show requested outputs, not installed publications.</p>` : A}
    ${graphState === "pending" ? b`<p class="info-band" role="status">Total graph updating; native cards remain available.</p>` : graphState === "invalid" ? b`<p class="warning-band" role="status">Total graph unavailable; native cards show saved draft status, not current dependencies.</p>` : A}
    <p>Watts and Amps control Home Assistant visibility. kWh adds or removes the energy sensor.</p>
    <details class="total-technical-details"><summary>Output details</summary><ul class="native-total-status" role="status">
      <li>Off Watts stays hidden in Home Assistant but remains internal when needed by Overall meter total, enabled kWh, or other totals.</li>
      <li>Off Amps stays hidden in Home Assistant but remains internal when needed by Overall meter total or other totals.</li>
      <li>kWh is checked when an energy sensor exists, including hidden sensors. Turning it off removes that sensor.</li>
    </ul></details>
    ${overall ? b`<fieldset class="default-total-card"><legend>Overall meter total (all monitored channels)</legend>
      <p>Circuit CTs can double-count service mains, so this native total is not relabeled Mains.</p><details class="total-technical-details"><summary>Formula details</summary><p>${boardFormula || "All monitored channels"}</p></details>
      <p>Covers: ${boardRanges || range(overall.leaf_channels)}.</p>
      <div class="default-total-controls">
        ${control("Overall meter total Watts", configuration.default_totals.overall.watts, (watts) => patch({ ...configuration.default_totals.overall, watts }), existingConfiguration?.default_totals.overall.watts)}
        ${control("Overall meter total Amps", configuration.default_totals.overall.amps, (amps) => patch({ ...configuration.default_totals.overall, amps }), existingConfiguration?.default_totals.overall.amps)}
        ${control("Overall meter total kWh", configuration.default_totals.overall.kwh, (kwh) => patch({ ...configuration.default_totals.overall, kwh }), existingConfiguration?.default_totals.overall.kwh)}
      </div>
    </fieldset>` : A}
    ${boards.map((source, boardIndex) => {
    if (custom.includes(source)) return A;
    const settings = configuration.default_totals.boards.find((board) => board.board_index === boardIndex)?.outputs;
    if (!settings) return A;
    const published = existingConfiguration?.default_totals.boards.find((board) => board.board_index === boardIndex)?.outputs;
    return b`<fieldset class="default-total-card"><legend>${source.label}</legend><p>${range(source.leaf_channels)}</p>
        <div class="default-total-controls">
          ${control(`${source.label} Watts`, settings.watts, (watts) => patch({ ...settings, watts }, boardIndex), published?.watts)}
          ${control(`${source.label} Amps`, settings.amps, (amps) => patch({ ...settings, amps }, boardIndex), published?.amps)}
          ${control(`${source.label} kWh`, settings.kwh, (kwh) => patch({ ...settings, kwh }, boardIndex), published?.kwh)}
        </div>
      </fieldset>`;
  })}
  </section>`;
}
const automaticRoleLabels = [
  ["grid", "Mains"],
  ["solar", "Solar"],
  ["subpanel", "Subpanel"],
  ["two_pole", "Two-pole circuit"]
];
function automaticTotalsSection(configuration, totals, writable, update, existingConfiguration = null) {
  if (!totals) return b`<section class="automatic-totals" aria-labelledby="automatic-totals-heading"><h2 id="automatic-totals-heading">Suggested circuit totals</h2><p class="info-band" role="status">Suggested totals are unavailable until the total graph is ready.</p></section>`;
  const patch = (candidateId, current, change, aggregates = configuration.aggregates) => update({
    ...configuration,
    automatic_totals: configuration.automatic_totals.some((item) => item.candidate_id === candidateId) ? configuration.automatic_totals.map((item) => item.candidate_id === candidateId ? { ...item, ...change } : item) : [...configuration.automatic_totals, { ...current, ...change }],
    aggregates
  });
  const pairedChannels = new Set(totals.automatic_candidates.flatMap((item) => item.sources.map((source) => source.channel)));
  const ambiguousRoles = automaticRoleLabels.filter(([role]) => configuration.channels.filter((channel) => channel.enabled && channel.role === role && !pairedChannels.has(channel.channel)).length > 2);
  return b`<section class="automatic-totals" aria-labelledby="automatic-totals-heading">
    <h2 id="automatic-totals-heading">Suggested circuit totals</h2>
    <p>Suggestions update as CTs are named and classified. Matching phase names (for example, Dryer L1/L2) can identify a two-pole circuit. Select a suggestion to add it.</p>
    ${ambiguousRoles.map(([, label]) => b`<p class="info-band" role="status">Multiple ${label} CTs cannot be paired automatically. Create them in Advanced totals.</p>`)}
    ${totals.automatic_totals.length ? totals.automatic_totals.map((resolved) => {
    const saved = configuration.automatic_totals.find((item) => item.candidate_id === resolved.candidate.candidate_id);
    const current = saved ?? { candidate_id: resolved.candidate.candidate_id, enabled: resolved.enabled, outputs: resolved.outputs };
    const currentName = current.name ?? resolved.candidate.name;
    const savedSensorIds = Boolean(existingConfiguration && (existingConfiguration.automatic_totals.some((item) => item.candidate_id === resolved.candidate.candidate_id && item.enabled) || existingConfiguration.aggregates.some((item) => item.aggregate_id === resolved.candidate.aggregate_id)));
    const sensorIds = currentName.trim() ? generatedTotalSensorIds(currentName, resolved.candidate.energy_mode, current.outputs) : [];
    const published = existingConfiguration?.automatic_totals.find((item) => item.candidate_id === resolved.candidate.candidate_id && item.enabled)?.outputs;
    const parents = configuration.aggregates.filter((aggregate) => aggregate.sources.some((source) => source.kind === "aggregate" && source.aggregate_id === resolved.candidate.aggregate_id));
    const sources = resolved.candidate.sources.map((source) => `CT${source.channel} · ${configuration.channels.find((channel) => channel.channel === source.channel)?.name ?? "Unnamed"}`).join(", ");
    const changeOutput = (key, checked) => patch(resolved.candidate.candidate_id, current, { outputs: { ...current.outputs, [key]: checked } });
    const changeEnabled = (event) => {
      const input = event.target;
      if (!writable || !confirmTotalOutputRemoval(currentName, published && Object.values(published).some(Boolean), input.checked)) {
        input.checked = current.enabled;
        return;
      }
      if (input.checked || !parents.length) return patch(resolved.candidate.candidate_id, current, { enabled: input.checked });
      const names = parents.map((parent) => parent.name).join(" and ");
      if (!window.confirm(`${names} uses ${currentName}. Remove it from ${names}?`)) {
        input.checked = true;
        return;
      }
      patch(resolved.candidate.candidate_id, current, { enabled: false }, configuration.aggregates.map((aggregate) => ({
        ...aggregate,
        sources: aggregate.sources.filter((source) => source.kind !== "aggregate" || source.aggregate_id !== resolved.candidate.aggregate_id)
      })));
    };
    const control = (key, label, disabled = false) => b`<label class="automatic-total-control"><input type="checkbox" role="switch" aria-label=${`${currentName} ${label}`} .checked=${current.outputs[key]} ?disabled=${!writable || disabled}
        @change=${(event) => {
      const input = event.target;
      if (!writable || disabled || !confirmTotalOutputRemoval(`${currentName} ${label}`, published?.[key], input.checked)) {
        input.checked = current.outputs[key];
        return;
      }
      changeOutput(key, input.checked);
    }} />${label}</label>`;
    return b`<fieldset class="automatic-total-card"><legend>${currentName}</legend>

        <label class="automatic-total-name">Name <input aria-label=${`${resolved.candidate.candidate_id} suggested total name`} maxlength="64" required .value=${l(currentName)} ?disabled=${!writable}
          @input=${(event) => patch(resolved.candidate.candidate_id, current, { name: event.target.value })} /></label>
<p>Sources: ${sources}</p><details class="total-technical-details"><summary>Technical details</summary><p class="aggregate-id">Total ID: <code>${resolved.candidate.aggregate_id}</code></p>        ${savedSensorIds ? b`<p class="aggregate-id">Existing sensor IDs are preserved; see Configuration review for exact IDs.</p>` : b`<p class="aggregate-id">Proposed sensor IDs: <code>${sensorIds.length ? sensorIds.join(", ") : currentName.trim() ? "none until an output is selected" : "enter a name first"}</code></p>`}
        <p>Formula: ${sourceFormula(resolved.candidate.sources, totals, configuration.aggregates)} · ${resolved.candidate.role.replaceAll("_", " ")} · ${resolved.candidate.measurement_method.replaceAll("_", " ")}</p>
</details>
        ${parents.length ? b`<p>Feeds into: ${parents.map((parent) => parent.name).join(" and ")}</p>` : ""}
        <label class="automatic-total-control"><input type="checkbox" role="switch" aria-label=${`Create ${currentName} total`} .checked=${current.enabled} ?disabled=${!writable} @change=${changeEnabled} />Create this total</label>
        <div class="automatic-total-controls">${control("watts", "Watts")}${control("amps", "Amps")}${control("kwh", "kWh", resolved.candidate.energy_mode === "none")}</div>
      </fieldset>`;
  }) : b`<p class="info-band" role="status">No server suggestions are available for this circuit configuration.</p>`}
  </section>`;
}
const methods = ["direct", "two_ct_sum", "one_ct_double_power", "both_conductors_one_ct"];
const energyModes = ["none", "consumption", "bidirectional", "generation"];
const roles = ["grid", "solar", "generator", "subpanel", "branch", "two_pole", "custom"];
const sameSource = (a2, b2) => a2.kind === "channel" && b2.kind === "channel" ? a2.channel === b2.channel : a2.kind === "native_total" && b2.kind === "native_total" ? a2.source_id === b2.source_id : a2.kind === "aggregate" && b2.kind === "aggregate" && a2.aggregate_id === b2.aggregate_id;
const errorText = (error) => error instanceof Error ? error.message : "Invalid total sources.";
const coverageLabel = (leaves) => {
  const sorted = [...new Set(leaves)].sort((a2, b2) => a2 - b2);
  return sorted.length > 1 && sorted.at(-1) - sorted[0] === sorted.length - 1 ? `CT${sorted[0]}–CT${sorted.at(-1)}` : sorted.map((channel) => `CT${channel}`).join(", ");
};
function aggregateDraftProblem(aggregate) {
  if (!aggregate.name.trim()) return "Enter a total name.";
  const { sources, measurement_method: method } = aggregate;
  if (!sources.length) return "Select at least one source.";
  const channels = sources.filter((source) => source.kind === "channel").length;
  if (channels && channels !== sources.length) return "Choose either CTs or totals as sources.";
  if (method === "direct") return "";
  if (method === "two_ct_sum") return channels === 2 ? "" : "Select exactly two CTs.";
  return channels === 1 ? "" : "Select exactly one CT.";
}
function advancedTotalsEditor(configuration, drafts, update, writable, reason, totals, preview = null, fresh = true, automaticSourcesFresh = fresh, existingConfiguration = null) {
  const hasSolar = configuration.channels.some((channel) => channel.enabled && channel.role === "solar");
  const catalog = totals ?? {
    native_sources: [],
    automatic_candidates: [],
    automatic_totals: [],
    stale_automatic_total_settings: [],
    migration: {
      parent_review_required: false,
      legacy_parent_links: [],
      native_visibility_confirmation_required: true,
      native_visibility_resolved: false
    }
  };
  const enabledAutomatic = (automaticSourcesFresh ? catalog.automatic_totals : []).filter((item) => configuration.automatic_totals.find((setting) => setting.candidate_id === item.candidate.candidate_id)?.enabled ?? item.enabled);
  const available = { ...catalog, automatic_candidates: enabledAutomatic.map((item) => item.candidate) };
  const patch = (aggregate, change) => {
    if (writable) update({ ...configuration, aggregates: configuration.aggregates.map((item) => item === aggregate ? { ...item, ...change } : item) });
  };
  const parentOf = (id2) => derivedParentId(id2, configuration.aggregates);
  const label = (source) => {
    try {
      return sourceFormula([source], catalog, configuration.aggregates);
    } catch {
      return "Unknown source";
    }
  };
  const rootOf = (id2, aggregates) => {
    const seen = /* @__PURE__ */ new Set();
    for (let next = derivedParentId(id2, aggregates); next !== null; next = derivedParentId(id2, aggregates)) {
      if (seen.has(id2)) throw new Error("Totals cannot form a cycle.");
      seen.add(id2);
      id2 = next;
    }
    return aggregates.find((item) => item.aggregate_id === id2);
  };
  const validateAddition = (aggregate, aggregates) => {
    for (const item of aggregates) {
      derivedParentId(item.aggregate_id, aggregates);
      for (const source of item.sources) if (source.kind === "aggregate") derivedParentId(source.aggregate_id, aggregates);
    }
    const root = rootOf(aggregate.aggregate_id, aggregates);
    sourceLeaves(root.sources, available, aggregates, [root.aggregate_id], aggregate.aggregate_id);
  };
  const sourceReason = (aggregate, source) => {
    if (aggregate.sources.some((item) => item.kind === "channel" !== (source.kind === "channel"))) return "Remove current sources before changing between CTs and totals.";
    if (source.kind !== "channel" && aggregate.measurement_method !== "direct") return "Nested totals require the Direct measurement method.";
    const max = aggregate.measurement_method === "direct" ? Infinity : aggregate.measurement_method === "two_ct_sum" ? 2 : 1;
    if (aggregate.sources.length >= max) return `This measurement method accepts ${max} CT${max === 1 ? "" : "s"}.`;
    try {
      if (source.kind === "aggregate") {
        const parent = parentOf(source.aggregate_id);
        if (parent && parent !== aggregate.aggregate_id) return "Already used by another total. Move it with Feeds into.";
        const candidate = configuration.aggregates.find((item) => item.aggregate_id === source.aggregate_id) ?? enabledAutomatic.find((item) => item.candidate.aggregate_id === source.aggregate_id)?.candidate;
        if (!candidate?.sources.length) return "Complete this child total's sources first.";
      }
      const changed = { ...aggregate, sources: [...aggregate.sources, source] };
      validateAddition(changed, configuration.aggregates.map((item) => item === aggregate ? changed : item));
      return "";
    } catch (error) {
      return errorText(error);
    }
  };
  const parentReason = (aggregate, parentId) => {
    if (parentId === null) return "";
    try {
      const moved = reparentAggregate(aggregate.aggregate_id, parentId, configuration.aggregates);
      validateAddition(moved.find((item) => item.aggregate_id === parentId), moved);
      return "";
    } catch (error) {
      return errorText(error);
    }
  };
  const add = () => {
    if (!writable) return;
    const ids = /* @__PURE__ */ new Set([...configuration.aggregates.map((item) => item.aggregate_id), ...catalog.automatic_candidates.map((item) => item.aggregate_id)]);
    let number2 = 1;
    while (ids.has(`aggregate-${number2}`)) number2++;
    update({ ...configuration, aggregates: [...configuration.aggregates, {
      aggregate_id: `aggregate-${number2}`,
      name: `Aggregate total ${number2}`,
      role: "branch",
      sources: [],
      measurement_method: "two_ct_sum",
      energy_mode: "consumption",
      outputs: { watts: true, amps: false, kwh: true },
      origin: "advanced"
    }] });
  };
  return b`<section aria-labelledby="advanced-totals-heading"><details class="advanced-totals" ?open=${!fresh || configuration.aggregates.length > 0 || catalog.stale_automatic_total_settings.length > 0}><summary id="advanced-totals-heading">Advanced totals</summary>
    <p>Watts and Amps control Home Assistant visibility. kWh controls the energy sensor, including hidden sensors; turning it off removes it.</p>
    ${!writable ? b`<p class="info-band" role="status">Aggregate editing unavailable: ${reason === "unmanaged_total_present" ? "This meter has legacy unmanaged totals." : "This meter does not expose managed totals."} Upgrade the meter configuration before editing. Existing aggregates remain reviewable.</p>` : A}
    ${!fresh ? b`<p class="info-band" role="status">Total graph unavailable or updating. Draft sources can still be edited or removed; complete the graph before continuing.</p>` : A}
    ${fresh && catalog.stale_automatic_total_settings.length ? b`<p class="info-band" role="status">${catalog.stale_automatic_total_settings.length} inactive automatic settings are retained for this plan but are not active.</p>` : A}
    <div class="aggregate-list">${configuration.aggregates.map((aggregate) => {
    let parent = "", problem = "", leaves = [], overlaps = false;
    try {
      parent = parentOf(aggregate.aggregate_id) ?? "";
      const issue = aggregateDraftProblem(aggregate);
      if (issue) throw new Error(`Incomplete total. ${issue}`);
      if (fresh) {
        leaves = sourceLeaves(aggregate.sources, available, configuration.aggregates, [aggregate.aggregate_id]);
        validateAddition(aggregate, configuration.aggregates);
        leaves = preview?.graph.leaf_channels[aggregate.aggregate_id] ?? leaves;
        overlaps = preview?.graph.independent_overlap_warnings.some((item) => item.first_id === aggregate.aggregate_id || item.second_id === aggregate.aggregate_id) ?? false;
        if (!preview && !parent) {
          const roots = [
            ...configuration.aggregates.filter((item) => item !== aggregate && !parentOf(item.aggregate_id)),
            ...enabledAutomatic.filter((item) => !parentOf(item.candidate.aggregate_id)).map((item) => item.candidate)
          ];
          overlaps = roots.some((item) => {
            try {
              return sourceLeaves(item.sources, available, configuration.aggregates, [item.aggregate_id]).some((channel) => leaves.includes(channel));
            } catch {
              return false;
            }
          });
        }
      }
    } catch (error) {
      problem = errorText(error);
    }
    const option = (source, text, accessibleLabel = text) => {
      const checked = aggregate.sources.some((item) => sameSource(item, source));
      const blocked = checked ? "" : sourceReason(aggregate, source);
      return b`<label class=${`aggregate-channel-option${checked ? " selected" : ""}`} title=${blocked || A}><input type="checkbox" aria-label=${`${aggregate.name}: ${accessibleLabel}`} aria-description=${blocked || A} .checked=${checked} ?disabled=${!writable || Boolean(blocked)}
          @change=${(event) => {
        const input = event.target;
        if (!writable || input.checked && sourceReason(aggregate, source)) {
          input.checked = checked;
          return;
        }
        if (!input.checked && source.kind !== "channel" && !window.confirm(`Remove ${label(source)} from ${aggregate.name}?${source.kind === "aggregate" ? " It becomes an independent report." : ""}`)) {
          input.checked = checked;
          return;
        }
        patch(aggregate, { sources: input.checked ? [...aggregate.sources, source] : aggregate.sources.filter((item) => !sameSource(item, source)) });
      }} /><span>${text}</span></label>`;
    };
    const published = existingConfiguration?.aggregates.find((item) => item.aggregate_id === aggregate.aggregate_id)?.outputs;
    const output = (key, text) => b`<label class="check-row"><input type="checkbox" aria-label=${`${aggregate.name} ${text}`} .checked=${aggregate.outputs[key]} ?disabled=${!writable || key === "kwh" && aggregate.energy_mode === "none"}
        @change=${(event) => {
      const input = event.target;
      if (!writable || key === "kwh" && aggregate.energy_mode === "none") {
        input.checked = aggregate.outputs[key];
        return;
      }
      if (!confirmTotalOutputRemoval(`${aggregate.name} ${text}`, published?.[key], input.checked)) {
        input.checked = aggregate.outputs[key];
        return;
      }
      patch(aggregate, { outputs: { ...aggregate.outputs, [key]: input.checked } });
    }} />${text}</label>`;
    const existing = [...enabledAutomatic.map((item) => item.candidate), ...configuration.aggregates.filter((item) => item !== aggregate)];
    const visibleSource = (source) => aggregate.sources.some((item) => sameSource(item, source)) || writable && !sourceReason(aggregate, source);
    const nativeChoices = catalog.native_sources.filter((item) => visibleSource({ kind: "native_total", source_id: item.source_id }));
    const existingChoices = existing.filter((item) => visibleSource({ kind: "aggregate", aggregate_id: item.aggregate_id }));
    const known = [
      ...catalog.native_sources.map((item) => ({ kind: "native_total", source_id: item.source_id })),
      ...existing.map((item) => ({ kind: "aggregate", aggregate_id: item.aggregate_id })),
      ...configuration.channels.filter((item) => item.enabled).map((item) => ({ kind: "channel", channel: item.channel }))
    ];
    return b`<fieldset class="aggregate-card" aria-label=${`${aggregate.name} aggregate`} ?disabled=${!writable}><legend>${aggregate.name}</legend>
        <div class="aggregate-fields">
          <div class="aggregate-name-field"><label>Name <input aria-label=${`${aggregate.aggregate_id} aggregate name`} maxlength="64" .value=${aggregate.name}
            @input=${(event) => {
      const input = event.target;
      if (!writable) {
        input.value = aggregate.name;
        return;
      }
      patch(aggregate, { name: input.value });
    }} /></label>
            <details class="total-technical-details"><summary>Identity details</summary><p class="aggregate-id">Total ID: <code>${aggregate.aggregate_id}</code></p>
            ${existingConfiguration && !existingConfiguration.aggregates.some((item) => item.aggregate_id === aggregate.aggregate_id) ? b`<p class="proposed-sensor-id">Proposed sensor ID prefix: <code>${generatedTotalId(aggregate.name)}</code></p>` : A}
            </details>
          </div>
          <label>Role <select aria-label=${`${aggregate.aggregate_id} aggregate role`} .value=${aggregate.role}
            @change=${(event) => {
      const input = event.target;
      if (!writable || !roles.includes(input.value)) {
        input.value = aggregate.role;
        return;
      }
      patch(aggregate, { role: input.value });
    }}>
            ${roles.map((role) => b`<option value=${role} ?selected=${role === aggregate.role}>${role === "grid" ? "Mains" : role === "branch" ? "Branch circuit" : role.replaceAll("_", " ")}</option>`)}</select></label>
          <label>Measurement method <select aria-label=${`${aggregate.aggregate_id} aggregate method`} .value=${aggregate.measurement_method}
            @change=${(event) => {
      const input = event.target;
      if (!writable || !methods.includes(input.value) || input.value !== "direct" && aggregate.sources.some((source) => source.kind !== "channel")) {
        input.value = aggregate.measurement_method;
        return;
      }
      patch(aggregate, { measurement_method: input.value });
    }}>${methods.map((method) => b`<option value=${method} ?selected=${method === aggregate.measurement_method} ?disabled=${method !== "direct" && aggregate.sources.some((source) => source.kind !== "channel")}>${method === "two_ct_sum" ? "Two CT Sum" : method.replaceAll("_", " ")}</option>`)}</select><small>Two CT Sum uses exactly two CTs. Nested totals use Direct.</small></label>
          <label>Energy behavior <select aria-label=${`${aggregate.aggregate_id} aggregate energy`} .value=${aggregate.energy_mode}
            @change=${(event) => {
      const input = event.target;
      if (!writable || !energyModes.includes(input.value) || input.value === "bidirectional" && !hasSolar && aggregate.energy_mode !== "bidirectional") {
        input.value = aggregate.energy_mode;
        return;
      }
      if (aggregate.outputs.kwh && !confirmTotalOutputRemoval(`${aggregate.name} kWh`, published?.kwh, input.value !== "none")) {
        input.value = aggregate.energy_mode;
        return;
      }
      patch(aggregate, { energy_mode: input.value, outputs: { ...aggregate.outputs, kwh: input.value === "none" ? false : aggregate.outputs.kwh } });
    }}>${energyModes.filter((mode) => mode !== "bidirectional" || hasSolar || aggregate.energy_mode === mode).map((mode) => b`<option value=${mode} ?selected=${mode === aggregate.energy_mode}>${mode[0].toUpperCase()}${mode.slice(1)}</option>`)}</select><small>Import/export totals require a Solar CT. kWh uses ESPHome's total_daily_energy from this total's Watts, not child kWh.</small></label>
          <label>Feeds into <select aria-label=${`${aggregate.name} Feeds into`} .value=${parent}
            @change=${(event) => {
      const input = event.target;
      try {
        if (!writable || parentReason(aggregate, input.value || null)) {
          input.value = parent;
          return;
        }
        if (parent && input.value === "" && !window.confirm(`Remove ${aggregate.name} from ${configuration.aggregates.find((item) => item.aggregate_id === parent)?.name}? It becomes an independent report.`)) {
          input.value = parent;
          return;
        }
        update({ ...configuration, aggregates: reparentAggregate(aggregate.aggregate_id, input.value || null, configuration.aggregates) });
      } catch {
        input.value = parent;
      }
    }}><option value="" ?selected=${!parent}>Independent report</option>${configuration.aggregates.filter((item) => item !== aggregate).map((item) => {
      const blocked = item.aggregate_id === parent ? "" : parentReason(aggregate, item.aggregate_id);
      return b`<option value=${item.aggregate_id} ?selected=${item.aggregate_id === parent} ?disabled=${Boolean(blocked)}>${item.name}${blocked ? ` — ${blocked}` : ""}</option>`;
    })}</select></label>
        </div>
        <p>Sources: ${aggregate.sources.length ? aggregate.sources.map(label).join(", ") : "Select sources"}</p><details class="total-technical-details"><summary>Formula details</summary><p class="aggregate-formula">Formula: ${aggregate.sources.length ? aggregate.sources.map(label).join(" + ") : "Select sources"}</p></details>
        ${fresh && !problem ? b`<p>Coverage: ${coverageLabel(leaves)}</p>` : A}
        ${problem ? b`<p class="warning-band" role="status">${problem} Complete the total before continuing.</p>` : A}
        ${overlaps ? b`<p class="warning-band" role="note">This total overlaps another report. Keep them separate; do not add them together.</p>` : A}
        <p>Select CTs or totals, not both. Remove current sources before switching.</p>
        ${nativeChoices.length ? b`<fieldset class="aggregate-sources"><legend>Native totals</legend><div class="aggregate-source-options">${nativeChoices.map((item) => option({ kind: "native_total", source_id: item.source_id }, item.label))}</div></fieldset>` : A}
        ${existingChoices.length ? b`<fieldset class="aggregate-sources"><legend>Existing totals</legend><div class="aggregate-source-options">${existingChoices.map((item) => option({ kind: "aggregate", aggregate_id: item.aggregate_id }, item.name))}</div></fieldset>` : A}
        <fieldset class="aggregate-sources aggregate-channels"><legend>CTs</legend><div class="aggregate-channel-groups">${Array.from({ length: Math.ceil(configuration.channels.length / 6) }, (_2, board) => {
      const channels = configuration.channels.filter((item) => item.enabled && Math.floor((item.channel - 1) / 6) === board).sort((left, right) => {
        const slot = (channel) => (channel - 1) % 6;
        const physical = (channel) => slot(channel) < 3 ? slot(channel) : 8 - slot(channel);
        return physical(left.channel) - physical(right.channel);
      });
      const used = channels.some((item) => aggregate.sources.some((source) => source.kind === "channel" && source.channel === item.channel));
      return channels.length ? b`<details class="aggregate-channel-group" ?open=${used} aria-label=${board ? `Add-on ${board} channels` : "Main Board channels"}><summary>${board ? `Add-on ${board}` : "Main Board"}</summary><div>${channels.map((item) => {
        const slot = (item.channel - 1) % 6;
        return b`<span style=${`--ct-column:${slot < 3 ? 1 : 2};--ct-row:${slot < 3 ? slot + 1 : 6 - slot}`}>
              ${option({ kind: "channel", channel: item.channel }, `CT${item.channel} · ${drafts.get(item.channel)?.name ?? item.name}`, `CT${item.channel}`)}
            </span>`;
      })}</div></details>` : A;
    })}</div></fieldset>
        ${aggregate.sources.filter((source) => !known.some((item) => sameSource(item, source))).map((source) => option(source, label(source)))}
        <div class="aggregate-actions">${output("watts", "Watts")}${output("amps", "Amps")}${output("kwh", "kWh")}
          <button class="secondary" data-action="delete-aggregate" @click=${() => {
      if (!writable) return;
      const parents = configuration.aggregates.filter((item) => item.sources.some((source) => source.kind === "aggregate" && source.aggregate_id === aggregate.aggregate_id));
      const children = aggregate.sources.filter((source) => source.kind === "aggregate").map(label);
      const message = `Delete ${aggregate.name}?${parents.length ? ` Remove it from ${parents.map((item) => item.name).join(" and ")}.` : ""}${children.length ? ` ${children.join(" and ")} will become independent reports.` : ""}${published && Object.values(published).some(Boolean) ? " Its existing outputs will be removed after installation and may affect Home Assistant dashboards, automations, or Energy settings." : ""}`;
      if (!window.confirm(message)) return;
      update({ ...configuration, aggregates: configuration.aggregates.filter((item) => item !== aggregate).map((item) => ({
        ...item,
        sources: item.sources.filter((source) => source.kind !== "aggregate" || source.aggregate_id !== aggregate.aggregate_id)
      })) });
    }}>Delete total</button>
        </div>
      </fieldset>`;
  })}</div>
    ${writable ? b`<button class="secondary" data-action="add-aggregate" @click=${add}>Create aggregate total</button>` : A}
  </details></section>`;
}
function recommendedReportingMultiplier(ratedCurrentA) {
  if (!Number.isFinite(ratedCurrentA) || ratedCurrentA < 0) return null;
  return ratedCurrentA <= 65.535 ? 1 : ratedCurrentA <= 131.07 ? 2 : ratedCurrentA <= 262.14 ? 4 : ratedCurrentA <= 524.28 ? 8 : null;
}
const resultingGain = (preset, multiplier, customGain) => (preset?.default_gain_ct ?? customGain) == null || !Number.isFinite(multiplier) || multiplier <= 0 ? null : Math.round((preset?.default_gain_ct ?? customGain) / multiplier);
async function focusTotal(root, id2) {
  await Promise.resolve();
  const input = root.querySelector(`[aria-label="${id2} aggregate name"]`);
  const details = input?.closest("details");
  if (details) details.open = true;
  input?.focus();
  input?.scrollIntoView?.({ block: "center" });
}
function ctInventoryStep(data, actions) {
  const {
    inventory,
    board,
    drafts,
    labelOnly = false,
    busy = false,
    configuration = null,
    managedTotals = true,
    managedTotalsReason = "",
    allowPreserveExistingGain = false,
    continueAllowed = true,
    totals = null,
    nativeTotalsReadable = false,
    nativeTotalsWritable = false,
    nativePreview = null,
    freshTotals = true,
    nativeGraphState = "ready",
    automaticTotalsWritable = false,
    meterInventory = null,
    automaticSourcesFresh = freshTotals,
    existingConfiguration = null,
    reviewRequirements = A,
    actionLabel = "Review configuration changes",
    busyLabel = "Preparing configuration review...",
    impact = null,
    blockedReason = ""
  } = data;
  const {
    setBoard,
    update,
    back,
    review,
    updateConfiguration = () => void 0,
    disableChannel = () => void 0,
    setLabelOnly,
    skip
  } = actions;
  const boardCount = Math.ceil(inventory.channels.length / 6);
  const search = data.editor?.search.trim().toLowerCase() ?? "";
  const rows = inventory.channels.filter(
    (channel) => channel.address.board_index === board && (!search || `${channel.channel} ct${channel.channel} ${drafts.get(channel.channel)?.name ?? channel.name}`.toLowerCase().includes(search))
  ).slice(0, 8);
  const referenceByGroup = new Map(
    configuration?.meter.voltage_references.flatMap(
      (reference) => reference.group_keys.map((group) => [group, reference])
    ) ?? []
  );
  const preserveNamedAutomaticDraft = configuration?.automatic_totals.some((item) => item.name !== void 0) === true;
  const patchChannel = (channel, patch) => configuration && updateConfiguration({
    ...configuration,
    channels: configuration.channels.map(
      (item) => item.channel === channel ? { ...item, ...patch } : item
    )
  });
  const ctIssue = ctDraftBlockedReason(inventory, drafts, labelOnly, existingConfiguration);
  const incomplete = !labelOnly && configuration?.aggregates.find(aggregateDraftProblem);
  const validDrafts = draftsAreValid(inventory, drafts, labelOnly, existingConfiguration);
  const canReview = !busy && continueAllowed && !incomplete && validDrafts;
  const reviewStatus = (ready) => {
    if (ctIssue) return ctIssue;
    if (incomplete) {
      return b`<strong>${incomplete.name.trim() || incomplete.aggregate_id}</strong> · ${aggregateDraftProblem(incomplete)}
        <button class="secondary" @click=${(event) => {
        const root = event.currentTarget.getRootNode();
        if (!data.totalsOnly) actions.openTotals?.();
        void focusTotal(root, incomplete.aggregate_id);
      }}>Fix total</button>`;
    }
    if (data.editor?.validationState === "failed") {
      return b`${data.editor.validationError || "Validation failed."}
        <button class="secondary" @click=${actions.retryValidation}>Retry validation</button>`;
    }
    if (data.editor?.validationState === "pending" || !labelOnly && nativeGraphState === "pending")
      return data.totalsOnly ? "Checking total formulas…" : "Checking draft…";
    if (!continueAllowed) {
      if (blockedReason && !data.totalsOnly && reviewRequirements !== A) return A;
      return blockedReason || "Resolve the configuration requirements before continuing.";
    }
    return ready;
  };
  if (data.totalsOnly)
    return b`<section class="step-content totals-screen">
      <h2>Optional totals</h2>
      <p>
        Combine CT readings for whole-home monitoring, a circuit, two-pole load,
        solar, subpanel, or a custom total. Review each formula and overlapping
        sources below.
      </p>
      <nav class="total-goals" aria-label="Choose total goal">
        ${[
      ["Whole home", "grid"],
      ["Circuit", "branch"],
      ["Two pole", "two_pole"],
      ["Solar", "solar"],
      ["Subpanel", "subpanel"],
      ["Custom", "custom"]
    ].map(
      ([goal, role]) => b`<button
              class="secondary"
              ?disabled=${!managedTotals || !configuration}
              @click=${(event) => {
        if (!configuration || !managedTotals) return;
        const root = event.currentTarget.getRootNode();
        const ids = new Set(
          configuration.aggregates.map((item) => item.aggregate_id)
        );
        let number2 = 1;
        while (ids.has(`aggregate-${number2}`)) number2++;
        updateConfiguration({
          ...configuration,
          aggregates: [
            ...configuration.aggregates,
            {
              aggregate_id: `aggregate-${number2}`,
              name: `${goal} total ${number2}`,
              role,
              sources: [],
              measurement_method: role === "two_pole" ? "two_ct_sum" : "direct",
              energy_mode: role === "solar" ? "generation" : role === "grid" && configuration.channels.some(
                (channel) => channel.enabled && channel.role === "solar"
              ) ? "bidirectional" : "consumption",
              outputs: { watts: true, amps: false, kwh: true },
              origin: "advanced"
            }
          ]
        });
        void focusTotal(root, `aggregate-${number2}`);
      }}
            >
              Add ${goal.toLowerCase()} total
            </button>`
    )}
      </nav>
      ${configuration && meterInventory ? totalsMigrationReview(meterInventory, updateConfiguration, nativePreview, freshTotals) : A}
      ${configuration && totals ? defaultTotalsSection(configuration, totals, nativeTotalsReadable, nativeTotalsWritable, updateConfiguration, nativeGraphState, meterInventory?.capabilities.reason_codes, existingConfiguration) : A}
      ${configuration && totals ? automaticTotalsSection(configuration, freshTotals || preserveNamedAutomaticDraft ? totals : null, automaticTotalsWritable, updateConfiguration, existingConfiguration) : A}
      ${configuration ? advancedTotalsEditor(configuration, drafts, updateConfiguration, managedTotals, managedTotalsReason, totals, nativePreview, freshTotals, automaticSourcesFresh, existingConfiguration) : A}
      <footer class="action-footer">
        <div class="totals-validation" role="status">
          ${reviewStatus(data.editor?.hasEdits ? "Draft changes are ready to review." : "Totals are optional. Return when finished.")}
        </div>
        ${!validDrafts ? b`<button
                class="secondary"
                @click=${() => {
      const channel = Number(ctIssue.match(/^CT(\d+)/)?.[1]);
      if (channel) actions.fixChannel?.(channel);
    }}
              >
                Fix
                ${ctIssue.match(/^CT\d+/)?.[0] ?? "circuit"}
              </button>` : A}
        <button class="secondary" @click=${back}>
          ${data.totalsFromHome ? "Back to meter" : "Back to circuits"}
        </button>
        ${data.editor?.hasEdits ? b`<button class="primary" data-action="continue" ?disabled=${!canReview} @click=${review}>${busy ? busyLabel : "Review configuration changes"}</button>` : A}
      </footer>
    </section>`;
  return b`
    <section
      class=${`step-content ct-step${data.editor ? " compact-editor" : ""}`}
      aria-labelledby="step-heading"
    >

      ${setLabelOnly ? b`<fieldset class="name-mode" ?disabled=${busy}>
              <legend>Edit target</legend>
              <label
                ><input
                  type="radio"
                  name="name-mode"
                  .checked=${!labelOnly}
                  @change=${() => setLabelOnly(false)}
                />Meter configuration</label
              ><label
                ><input
                  type="radio"
                  name="name-mode"
                  .checked=${labelOnly}
                  @change=${() => setLabelOnly(true)}
                />Home Assistant names only</label
              >
            </fieldset>` : A}
      ${data.editor ? editorToolbar(data, actions) : A}
      <div class="editor-guides">
      ${labelOnly ? A : b`<details class="editor-safety" ?open=${!data.editor}>
              <summary>CT wiring safety</summary>
              <p class="info-band">
                CT numbering starts at the top-left connector on each board and
                continues counterclockwise, then continues upward through the
                board stack. A circuit's voltage reference is determined by the
                physical voltage setup and cannot be changed in software.
              </p>
              <p class="warning-band" role="note">
                <strong>Physical work required:</strong> CT wiring and panel
                changes must be performed safely; the helper cannot verify them.
              </p>
            </details>`}
      ${data.editor && !labelOnly ? b`<details class="ct-board-map">
              <summary>CT connector map</summary>
              <p>
                Component side facing you, ESP32 3.3 V corner at the top-left;
                AC input at the bottom. Left side top to bottom:
                CT${board * 6 + 1}, CT${board * 6 + 2}, CT${board * 6 + 3};
                right side top to bottom: CT${board * 6 + 6},
                CT${board * 6 + 5}, CT${board * 6 + 4}.
              </p>
              <div
                class="physical-ct-ports"
                aria-label="Physical CT connector map"
              >
                ${[1, 6, 2, 5, 3, 4].map((port) => b`<button class="secondary" @click=${() => actions.fixChannel?.(board * 6 + port, "name")}>CT${board * 6 + port}</button>`)}
              </div>
              <small
                ><a
                  href="https://github.com/CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter/blob/master/Images/6-channel_diagram.png"
                  target="_blank"
                  rel="noopener noreferrer"
                  >CircuitSetup connector diagram</a
                ></small
              >
            </details>` : A}
      </div>
      <div
        class="board-tabs"
        role="tablist"
        aria-label="Meter boards"
        aria-orientation="horizontal"
      >
        ${Array.from(
    { length: boardCount },
    (_2, index) => b`
            <button
              ?disabled=${busy}
              role="tab"
              id=${`board-tab-${index}`}
              data-board-tab=${index}
              aria-selected=${index === board}
              aria-controls="board-panel"
              tabindex=${index === board ? "0" : "-1"}
              @keydown=${(event) => moveTab(event, index)}
              @click=${() => setBoard(index)}
            >
              ${index === 0 ? "Main Board" : `Add-on ${index}`} ·
              CT${index * 6 + 1}–${Math.min(index * 6 + 6, inventory.channels.length)}${data.editor ? ` · ${inventory.channels.filter(
      (channel) => channel.address.board_index === index && (!drafts.get(channel.channel) || Boolean(checkName(drafts.get(channel.channel).name)) || !labelOnly && !validDraft(
        inventory,
        drafts.get(channel.channel),
        existingConfiguration?.channels.find(
          (item) => item.channel === channel.channel
        )
      ))
    ).length} incomplete` : ""}
            </button>
          `
  )}
      </div>

      <div
        id="board-panel"
        role="tabpanel"
        aria-labelledby=${`board-tab-${board}`}
      >
        <div
          class=${`ct-table${labelOnly ? " ct-names-only" : ""}`}
          role="table"
          aria-rowcount=${inventory.channels.length + 1}
        >
          <div class="ct-header" role="row" aria-rowindex="1">
            <span role="columnheader">CT</span
            >${labelOnly ? b`<span role="columnheader">Home Assistant name</span>` : b`<span role="columnheader">Active</span>${data.editor ? A : b`<span role="columnheader">Circuit name</span>`}<span role="columnheader">Circuit type</span><span role="columnheader">CT model / rating</span><span role="columnheader">Range status</span>`}
          </div>
          <div class="ct-window" aria-label="Current transformers">
            ${rows.map((channel) => {
    const draft = drafts.get(channel.channel) ?? {
      name: channel.name,
      modelId: channel.selected_model_id ?? "",
      multiplier: channel.reporting_multiplier,
      burdenAcknowledged: false,
      expanded: false
    };
    const preset = inventory.catalog.presets.find(
      (item) => item.model_id === draft.modelId
    );
    const gain = resultingGain(
      preset,
      draft.multiplier,
      draft.modelId === "custom" ? draft.customGainCt : void 0
    );
    const existing = existingConfiguration?.channels.find(
      (item) => item.channel === channel.channel
    );
    const retained = keepsExistingCtSettings(draft, existing);
    const recommendation = preset ? recommendedReportingMultiplier(preset.rated_current_a) : null;
    const effectiveRange = draft.multiplier * 65.535;
    const circuit = configuration?.channels.find(
      (item) => item.channel === channel.channel
    );
    const fieldProblem = ctDraftBlockedReason(
      { ...inventory, channels: [channel] },
      /* @__PURE__ */ new Map([[channel.channel, draft]]),
      labelOnly,
      existingConfiguration
    );
    const reference = referenceByGroup.get(
      `${channel.address.board_index === 0 ? "main" : `addon${channel.address.board_index}`}_${channel.address.group_index + 1}`
    );
    if (labelOnly && data.editor)
      return b`<div class="circuit-summary ct-name-summary">
                  <strong>CT${channel.channel}</strong
                  ><label
                    ><input
                      aria-label=${`CT${channel.channel} name`}
                      aria-invalid=${Boolean(fieldProblem)}
                      .value=${l(draft.name)}
                      @input=${(event) => update(channel.channel, { name: event.target.value })}
                    /><small>Home Assistant name</small>
                    ${fieldProblem ? b`<small class="ct-field-error">${fieldProblem}</small>` : A}</label
                  ><button
                    class="secondary"
                    aria-label=${`Undo CT${channel.channel}`}
                    ?disabled=${!data.editor.dirtyChannels.includes(channel.channel)}
                    @click=${() => actions.undoChannel?.(channel.channel)}
                  >
                    Undo
                  </button>
                </div>`;
    if (labelOnly)
      return b`<div
                  class="ct-row ct-name-row"
                  data-ct-row
                  role="row"
                  aria-rowindex=${channel.channel + 1}
                  aria-label=${`CT${channel.channel}`}
                >
                  <strong role="cell">CT${channel.channel}</strong
                  ><label role="cell"
                    ><span class="mobile-label">Home Assistant name</span
                    ><input
                      aria-label=${`CT${channel.channel} name`}
                      .value=${l(draft.name)}
                      @input=${(event) => update(channel.channel, { name: event.target.value })}
                  /></label>
                </div>`;
    if (!data.editor && circuit && !circuit.enabled)
      return b`<div
                  class="ct-row ct-unused-row"
                  data-ct-row
                  role="row"
                  aria-rowindex=${channel.channel + 1}
                  aria-label=${`CT${channel.channel}`}
                >
                  <strong role="cell">CT${channel.channel}</strong
                  ><label role="cell" class="check-row"
                    ><input
                      type="checkbox"
                      aria-label=${`CT${channel.channel} used`}
                      .checked=${false}
                      @change=${() => patchChannel(channel.channel, { enabled: true, role: circuit.role === "unused" ? "branch" : circuit.role })}
                    />Used</label
                  >
                  <span role="cell" aria-colspan="4"
                    >${draft.name} - unused; saved CT settings kept.</span
                  >
                </div>`;
    return b`
                ${data.editor ? b`<div
                        class="circuit-summary"
                        data-channel=${channel.channel}
                      >
                        <label class="ct-select" title="Select for bulk editing"
                          ><input
                            type="checkbox"
                            aria-label=${`Select CT${channel.channel}`}
                            .checked=${data.editor.selected.includes(channel.channel)}
                            @change=${() => actions.toggleSelection?.(channel.channel)}
                          />CT${channel.channel}</label
                        >
                        <label
                          ><input
                            aria-label=${`CT${channel.channel} name`}
                            aria-invalid=${Boolean(checkName(draft.name))}
                            .value=${l(draft.name)}
                            @input=${(event) => update(channel.channel, { name: event.target.value })}
                          /><small
                            >${circuit?.enabled === false ? "Inactive" : "Active"} ·
                            ${preset ? `${preset.rated_current_a} A` : draft.modelId || "Choose model"}
                            ·
                            ${circuit ? roleLabel(circuit.role) : "Circuit"}</small
                          >
                          ${fieldProblem ? b`<small class="ct-field-error" id=${`ct-error-${channel.channel}`}>${fieldProblem}</small>` : A}
                        </label>
                        <button
                          class="secondary"
                          aria-label=${`Undo CT${channel.channel}`}
                          ?disabled=${!data.editor.dirtyChannels.includes(channel.channel)}
                          @click=${() => actions.undoChannel?.(channel.channel)}
                        >
                          Undo
                        </button>
                        <button
                          class="secondary"
                          aria-label=${`Edit CT${channel.channel}`}
                          aria-expanded=${draft.expanded}
                          @click=${() => update(channel.channel, { expanded: !draft.expanded })}
                        >
                          Edit
                        </button>
                      </div>` : A}
                <div
                  class="circuit-expanded"
                  ?hidden=${Boolean(data.editor && !draft.expanded)}
                >
                  <div
                    class="ct-row"
                    data-ct-row
                    data-ct-group=${channel.address.group_index}
                    role="row"
                    aria-rowindex=${channel.channel + 1}
                    aria-label=${`CT${channel.channel}`}
                  >
                    <strong class="ct-index" role="cell"
                      >CT${channel.channel}</strong
                    >
                    ${circuit ? b`<label role="cell" class="check-row" title="Uncheck to mark this CT inactive"
                            ><input
                              type="checkbox"
                              aria-label=${`CT${channel.channel} active`}
                              .checked=${l(circuit.enabled)}
                              @change=${(event) => event.target.checked ? patchChannel(channel.channel, {
      enabled: true,
      role: circuit.role === "unused" ? "branch" : circuit.role
    }) : disableChannel(channel.channel)}
                          />Active</label>` : b`<span role="cell"
                            ><span class="mobile-label">Active</span>—</span
                          >`}
                    ${data.editor ? A : b`<label role="cell"
                      ><span class="mobile-label">Circuit name</span
                      ><input
                        aria-label=${`CT${channel.channel} name`}
                        .value=${l(draft.name)}
                        @input=${(event) => update(channel.channel, { name: event.target.value })}
                    /></label>`}
                    ${circuit ? b`<label role="cell"
                            ><span class="mobile-label">Circuit type</span
                            ><select
                              aria-label=${`CT${channel.channel} role`}
                              .value=${circuit.role}
                              ?disabled=${!circuit.enabled}
                              @change=${(event) => patchChannel(channel.channel, { role: event.target.value })}
                            >
                              ${ROLES.filter((role) => role !== "unused").map((role) => b`<option value=${role} ?selected=${role === circuit.role}>${roleLabel(role)}</option>`)}
                            </select></label
                          >` : b`<span role="cell"
                            ><span class="mobile-label">Role</span>—</span
                          >`}
                    <div role="cell" class="ct-model-field">
                      <label
                        ><span class="mobile-label">CT model / rating</span
                        ><select
                          aria-label=${`CT${channel.channel} model`}
                          aria-invalid=${!draft.preserveExistingGain && !draft.modelId}
                          aria-describedby=${fieldProblem ? `ct-error-${channel.channel}` : A}
                          .value=${draft.modelId}
                          ?disabled=${labelOnly || draft.preserveExistingGain}
                          @change=${(event) => {
      const modelId = event.target.value;
      const selectedPreset = inventory.catalog.presets.find(
        (item) => item.model_id === modelId
      );
      update(channel.channel, {
        modelId,
        preserveExistingGain: false,
        multiplier: draft.multiplierMode === "manual" ? draft.multiplier : selectedPreset ? recommendedReportingMultiplier(
          selectedPreset.rated_current_a
        ) ?? draft.multiplier : draft.multiplier,
        multiplierMode: draft.multiplierMode ?? "automatic",
        burdenAcknowledged: (existing ? existing.burden_output_acknowledged : channel.selection_verified_against_config) && modelId === channel.selected_model_id && (modelId === "custom" || selectedPreset?.requires_burden_jumper_cut === true),
        expanded: false
      });
    }}
                        >
                          <option value="" ?selected=${draft.modelId === ""}>
                            Choose model
                          </option>
                          ${inventory.catalog.presets.map((item) => b`<option value=${item.model_id} ?selected=${draft.modelId === item.model_id}>${item.label}</option>`)}
                          <option
                            value="custom"
                            ?selected=${draft.modelId === "custom"}
                          >
                            Custom Gain
                          </option></select
                        >${preset ? b`<small>${preset.rated_current_a} A</small>` : A}<span
                          class="sr-status"
                          data-voltage-reference
                          >${reference?.label || reference?.reference_id || circuit?.voltage_reference_id || "—"}</span
                        ></label
                      >
                      ${!draft.preserveExistingGain && draft.modelId === "custom" ? b`<div class="ct-detail custom-fields">
                              <label
                                >Custom Gain
                                <input
                                  type="number"
                                  min="1"
                                  max="65535"
                                  step="1"
                                  aria-label=${`CT${channel.channel} custom gain`}
                                  aria-invalid=${!Number.isInteger(draft.customGainCt) || draft.customGainCt < 1 || draft.customGainCt > 65535}
                                  aria-describedby=${fieldProblem ? `ct-error-${channel.channel}` : A}
                                  ?disabled=${labelOnly}
                                  .value=${draft.customGainCt === void 0 ? "" : String(draft.customGainCt)}
                                  @input=${(event) => update(channel.channel, { customGainCt: Number(event.target.value) })}
                              /></label>
                            </div>` : A}
                      ${retained && !draft.burdenAcknowledged && (draft.modelId === "custom" || preset?.requires_burden_jumper_cut) ? b`<p class="info-band">Existing CT settings retained. Changing CT settings requires any applicable burden-output confirmation.</p>` : A}
                      ${!draft.preserveExistingGain && !retained && (draft.modelId === "custom" || preset?.requires_burden_jumper_cut) ? b`<div class="warning-band">
                              <label class="check-row"
                                ><input
                                  type="checkbox"
                                  aria-label=${`CT${channel.channel} burden output acknowledgement`}
                                  ?disabled=${labelOnly}
                                  .checked=${draft.burdenAcknowledged}
                                  @change=${(event) => update(channel.channel, { burdenAcknowledged: event.target.checked })}
                                />
                                I checked the burden-output requirement for
                                CT${channel.channel}</label
                              >
                            </div>` : A}
                    </div>
                    <span role="cell"
                      ><span class="mobile-label">Range status</span
                      >${draft.preserveExistingGain ? "Existing gain kept" : recommendation === null && preset ? "Rating exceeds ×8 range" : effectiveRange < (preset?.rated_current_a ?? 0) ? `Too small: ${effectiveRange} A` : `Up to ${effectiveRange} A`}</span
                    >
                  </div>
                  ${allowPreserveExistingGain && !channel.selection_verified_against_config && channel.raw_gain_ct > 0 ? b`<label class="check-row preserve-gain"
                          ><input
                            type="checkbox"
                            aria-label=${`CT${channel.channel} keep existing gain`}
                            ?disabled=${labelOnly}
                            .checked=${draft.preserveExistingGain === true}
                            @change=${(event) => update(channel.channel, { preserveExistingGain: event.target.checked, expanded: true })}
                          /><span>Keep existing gain (${channel.raw_gain_ct})
                          ${draft.preserveExistingGain && preset && preset.model_id === channel.selected_model_id ? b`<small>Gain matches ${preset.label}</small>` : A}</span></label
                        >` : A}
                  ${!draft.preserveExistingGain && preset && (recommendation === null || effectiveRange < preset.rated_current_a) ? b`<div class="warning-band" role="status">CT${channel.channel}: this selection needs a range of at least ${preset.rated_current_a} A. Continue is blocked.${recommendation ? b`<button class="secondary" @click=${() => update(channel.channel, { multiplier: recommendation, multiplierMode: "automatic" })}>Use valid ×${recommendation} range</button>` : A}</div>` : A}
                  <details
                    class="technical-details"
                    ?open=${data.editor ? draft.technicalExpanded === true : draft.expanded}
                    @toggle=${(event) => update(channel.channel, data.editor ? { technicalExpanded: event.currentTarget.open } : { expanded: event.currentTarget.open })}
                  >
                    <summary>Technical details</summary>
                    <dl class="ct-detail">
                      <div>
                        <dt>Raw gain</dt>
                        <dd>${channel.raw_gain_ct}</dd>
                      </div>
                      <div>
                        <dt>Divided gain</dt>
                        <dd>${gain ?? "—"}</dd>
                      </div>
                      <div>
                        <dt>Voltage reference</dt>
                        <dd data-voltage-reference>
                          ${reference?.label || reference?.reference_id || circuit?.voltage_reference_id || "—"}
                        </dd>
                      </div>
                      <div class="ct-reporting-multiplier">
                        <dt>Reporting multiplier</dt>
                        <dd>
                          <label class="check-row"
                            ><input
                              type="checkbox"
                              aria-label=${`CT${channel.channel} manual multiplier`}
                              ?checked=${draft.multiplierMode === "manual"}
                              ?disabled=${labelOnly || draft.preserveExistingGain}
                              @change=${(event) => update(channel.channel, { multiplierMode: event.target.checked ? "manual" : "automatic", multiplier: event.target.checked ? draft.multiplier : recommendation ?? draft.multiplier })}
                            />
                            Manual override</label
                          >
                          <select
                            aria-label=${`CT${channel.channel} multiplier`}
                            .value=${String(draft.multiplier)}
                            ?disabled=${labelOnly || draft.preserveExistingGain || draft.multiplierMode !== "manual"}
                            @change=${(event) => update(channel.channel, { multiplier: Number(event.target.value), multiplierMode: "manual" })}
                          >
                            ${[1, 2, 4, 8].map((value) => b`<option value=${value} ?selected=${draft.multiplier === value}>×${value}</option>`)}
                          </select>
                        </dd>
                      </div>
                      <div>
                        <dt>Rated current</dt>
                        <dd>
                          ${preset?.rated_current_a ?? "Custom"}${preset ? " A" : ""}
                        </dd>
                      </div>
                      <div>
                        <dt>Output</dt>
                        <dd>${preset?.secondary ?? "Custom"}</dd>
                      </div>
                      <div>
                        <dt>Official default gain</dt>
                        <dd>${preset?.default_gain_ct ?? "Custom"}</dd>
                      </div>
                      <div>
                        <dt>Burden note</dt>
                        <dd>
                          ${preset?.notes || (preset?.requires_burden_jumper_cut ? "Review burden jumper." : "No special burden change.")}
                        </dd>
                      </div>
                    </dl>
                  </details>
                </div>
              `;
  })}
          </div>
        </div>
      </div>
      <p>
        ${labelOnly ? "Edit the names shown in Home Assistant." : "Choose a CT model for each used circuit. Reporting range is set automatically."}
      </p>
      ${meterInventory && !labelOnly ? b`<div class="graph-status">
              <details>
                <summary>Measurement details</summary>
                ${impact ? b`<p>${impact.enabled_channel_count} enabled channels; ${impact.numeric_entity_count + impact.text_entity_count} ${meterInventory.totals.migration.native_visibility_resolved ? "Helper-managed measurements" : "confirmed Helper-managed measurements (incomplete: native visibility unresolved)"} (${impact.numeric_entity_count} numeric, ${impact.text_entity_count} text), ${impact.energy_entity_count} energy; ${impact.public_total_entity_count} public total entities; ${impact.internal_total_sensor_count} internal total sensors; approximately ${impact.approximate_publications_per_second.toFixed(1)} publications/sec.</p>` : b`<p role="status">${nativeGraphState === "pending" ? "Updating total graph and counts…" : "Total graph unavailable: correct the draft before reviewing counts."}</p>`}
              </details>
            </div>` : A}
      ${impact && impact.numeric_entity_count + impact.text_entity_count >= 100 && !labelOnly ? b`<p class="warning-band" role="status">Warning: high entity count. Review enabled measurements if Home Assistant becomes slow.</p>` : A}
      <p class="row-count">
        Showing ${rows[0]?.channel ?? 0}–${rows.at(-1)?.channel ?? 0} of
        ${inventory.channels.length} CTs
      </p>
      ${data.editor && !data.totalsOnly && !labelOnly ? b`<div class="editor-totals-summary"><button class="secondary" @click=${actions.openTotals}>Configure totals</button><span>${configuration?.aggregates.length ?? 0} custom totals. Review formulas and overlapping sources before applying.</span></div>` : A}
      ${!data.editor || data.totalsOnly ? b`
              ${!labelOnly && configuration && meterInventory ? totalsMigrationReview(meterInventory, updateConfiguration, nativePreview, freshTotals) : A}
              ${!labelOnly && configuration && totals ? defaultTotalsSection(configuration, totals, nativeTotalsReadable, nativeTotalsWritable, updateConfiguration, nativeGraphState, meterInventory?.capabilities.reason_codes, existingConfiguration) : A}
              ${!labelOnly && configuration && totals ? automaticTotalsSection(configuration, freshTotals || preserveNamedAutomaticDraft ? totals : null, automaticTotalsWritable, updateConfiguration, existingConfiguration) : A}
              ${!labelOnly && configuration ? advancedTotalsEditor(configuration, drafts, updateConfiguration, managedTotals, managedTotalsReason, totals, nativePreview, freshTotals, automaticSourcesFresh, existingConfiguration) : A}
            ` : A}
      ${reviewRequirements !== A && meterInventory?.warnings.includes("legacy_generic_totals_unmanaged") ? b`<p class="warning-band" role="status">Existing generic totals are unmanaged and stay unchanged unless reviewed migration replaces them.</p>` : A}
      ${!continueAllowed || !validDrafts ? b`<p class="warning-band" role="status" data-ct-blocked-reason>${blockedReason || ctIssue || "Resolve the configuration requirements above before continuing."}</p>` : A}
      ${skip && existingConfiguration && !labelOnly ? b`<p>Continue with saved meter settings to leave draft configuration changes unapplied.</p>` : A}
      <footer class="action-footer offset-footer">
        ${data.editor ? b`<div class="editor-validation">
                  <div role="status">${reviewStatus(reviewRequirements === A ? `${data.editor.meterCount} meter changes · ${data.editor.labelCount} Home Assistant name changes` : "")}</div>
                  ${reviewRequirements}
                </div>
                ${!validDrafts ? b`<button
                        class="secondary"
                        @click=${() => {
    const channel = Number(ctIssue.match(/^CT(\d+)/)?.[1]);
    if (channel)
      actions.fixChannel?.(
        channel,
        ctIssue.includes("name") ? "name" : ctIssue.includes("custom gain") ? "custom gain" : ctIssue.includes("burden") ? "burden output acknowledgement" : "model"
      );
  }}
                      >
                        Fix
                        ${ctIssue.match(/^CT\d+/)?.[0] ?? "first issue"}
                      </button>` : A}` : A}
        <button class="secondary" ?disabled=${busy} @click=${back}>Back</button>
        ${skip && existingConfiguration && !labelOnly ? b`<button class="secondary" data-action="skip-circuit-changes" ?disabled=${busy} @click=${skip}>Continue to calibration with saved settings</button>` : A}

        <button
          class="primary"
          data-action="continue"
          ?disabled=${!canReview}
          @click=${review}
        >
          ${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>${busyLabel}` : actionLabel}
        </button>
      </footer>
    </section>
  `;
}
function checkName(value) {
  if (!value.trim()) return "enter a name.";
  if (Array.from(value.trim()).length > 64) return "shorten the name to 64 characters or fewer.";
  if (/\p{Cc}/u.test(value)) return "remove control characters from the name.";
  return "";
}
function ctDraftBlockedReason(inventory, drafts, labelOnly, existingConfiguration) {
  for (const channel of inventory.channels) {
    const draft = drafts.get(channel.channel);
    const name = `CT${channel.channel}`;
    if (!draft) return `${name}: enter a name.`;
    const nameIssue = checkName(draft.name);
    if (nameIssue) return `${name}: ${nameIssue}`;
    if (labelOnly || validDraft(
      inventory,
      draft,
      existingConfiguration?.channels.find(
        (item) => item.channel === channel.channel
      )
    ))
      continue;
    if (!draft.modelId) return `${name}: choose a CT model.`;
    if (draft.modelId === "custom" && (!Number.isInteger(draft.customGainCt) || draft.customGainCt < 1 || draft.customGainCt > 65535))
      return `${name}: enter a custom gain from 1 to 65535.`;
    const preset = inventory.catalog.presets.find(
      (item) => item.model_id === draft.modelId
    );
    if ((draft.modelId === "custom" || preset?.requires_burden_jumper_cut) && !draft.burdenAcknowledged && !keepsExistingCtSettings(
      draft,
      existingConfiguration?.channels.find(
        (item) => item.channel === channel.channel
      )
    ))
      return `${name}: confirm the burden-output requirement beside the CT model.`;
    return `${name}: choose a valid model and reporting range.`;
  }
  return "";
}
const ROLES = [
  "grid",
  "solar",
  "generator",
  "subpanel",
  "branch",
  "two_pole",
  "custom",
  "unused"
];
function roleLabel(role) {
  return role === "grid" ? "Mains" : role === "branch" ? "Branch circuit" : role.replaceAll("_", " ");
}
const channelSources = (aggregate) => aggregate.sources.flatMap(
  (source) => source.kind === "channel" ? [source.channel] : []
);
function circuitConfigurationIsValid(configuration, ctCount) {
  const references = new Set(
    configuration.meter.voltage_references.map(
      (reference) => reference.reference_id
    )
  );
  const referenceByGroup = new Map(
    configuration.meter.voltage_references.flatMap(
      (reference) => reference.group_keys.map(
        (group) => [group, reference.reference_id]
      )
    )
  );
  if (configuration.channels.length !== ctCount || new Set(configuration.channels.map((channel) => channel.channel)).size !== ctCount || configuration.channels.some(
    (channel) => channel.channel < 1 || channel.channel > ctCount || !channel.name.trim() || !channel.model_id.trim() || !references.has(channel.voltage_reference_id) || channel.enabled === (channel.role === "unused") || referenceByGroup.get(
      `${channel.channel <= 6 ? "main" : `addon${Math.floor((channel.channel - 1) / 6)}`}_${Math.floor((channel.channel - 1) % 6 / 3) + 1}`
    ) !== channel.voltage_reference_id
  ))
    return false;
  const ids = /* @__PURE__ */ new Set();
  try {
    for (const aggregate of configuration.aggregates) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(aggregate.aggregate_id) || ids.has(aggregate.aggregate_id) || aggregateDraftProblem(aggregate) || new Set(aggregate.sources.map((source) => JSON.stringify(source))).size !== aggregate.sources.length)
        return false;
      ids.add(aggregate.aggregate_id);
      const channels = channelSources(aggregate);
      if (aggregate.energy_mode === "none" && aggregate.outputs.kwh || channels.some(
        (channel) => channel < 1 || channel > ctCount || !configuration.channels[channel - 1]?.enabled
      ))
        return false;
      const parent = derivedParentId(
        aggregate.aggregate_id,
        configuration.aggregates
      );
      reparentAggregate(
        aggregate.aggregate_id,
        parent,
        configuration.aggregates
      );
    }
  } catch {
    return false;
  }
  if (configuration.automatic_totals.some(
    (item) => item.name !== void 0 && !item.name.trim()
  ))
    return false;
  return true;
}
function changesFromDrafts(inventory, drafts) {
  return inventory.channels.flatMap((channel) => {
    const draft = drafts.get(channel.channel);
    if (!draft || !isDirty(channel, draft)) return [];
    if (draft.preserveExistingGain)
      return [
        {
          channel: channel.channel,
          name: draft.name.trim(),
          model_id: channel.selected_model_id ?? "",
          reporting_multiplier: channel.reporting_multiplier
        }
      ];
    const preset = inventory.catalog.presets.find(
      (item) => item.model_id === draft.modelId
    );
    const change = {
      channel: channel.channel,
      name: draft.name.trim(),
      model_id: draft.modelId,
      reporting_multiplier: draft.multiplier
    };
    if (draft.modelId === "custom") {
      if (draft.customGainCt !== void 0)
        change.custom_gain_ct = draft.customGainCt;
      change.custom_label = change.name;
      change.burden_output_acknowledged = draft.burdenAcknowledged;
    } else if (preset?.requires_burden_jumper_cut) {
      change.burden_output_acknowledged = draft.burdenAcknowledged;
    }
    return [change];
  });
}
function isDirty(channel, draft) {
  if (draft.preserveExistingGain) return draft.name !== channel.name;
  return draft.name !== channel.name || draft.modelId !== (channel.selected_model_id ?? "") || draft.multiplier !== channel.reporting_multiplier || draft.modelId === "custom" && resultingGain(void 0, draft.multiplier, draft.customGainCt) !== channel.raw_gain_ct;
}
function keepsExistingCtSettings(draft, existing) {
  return Boolean(
    existing && draft.modelId === existing.model_id && draft.multiplier === existing.reporting_multiplier && (draft.customGainCt ?? null) === existing.custom_gain_ct
  );
}
function validDraft(inventory, draft, existing) {
  if (checkName(draft.name)) return false;
  if (draft.preserveExistingGain) return true;
  if (!draft.modelId || ![1, 2, 4, 8].includes(draft.multiplier))
    return false;
  if (draft.modelId === "custom")
    return Number.isInteger(draft.customGainCt) && draft.customGainCt >= 1 && draft.customGainCt <= 65535 && (draft.burdenAcknowledged || keepsExistingCtSettings(draft, existing));
  const preset = inventory.catalog.presets.find(
    (item) => item.model_id === draft.modelId
  );
  return Boolean(preset) && effectiveRangeIsSafe(preset, draft.multiplier) && (!preset?.requires_burden_jumper_cut || draft.burdenAcknowledged || keepsExistingCtSettings(draft, existing));
}
function effectiveRangeIsSafe(preset, multiplier) {
  return multiplier * 65.535 >= preset.rated_current_a;
}
function draftsAreValid(inventory, drafts, labelOnly = false, existingConfiguration = null) {
  if (labelOnly)
    return [...drafts].every(([channel, draft]) => {
      const current = inventory.channels.find(
        (item) => item.channel === channel
      );
      return Boolean(current) && !checkName(draft.name);
    });
  for (const channel of inventory.channels) {
    const draft = drafts.get(channel.channel);
    if (!draft) return false;
    if (!validDraft(
      inventory,
      draft,
      existingConfiguration?.channels.find(
        (item) => item.channel === channel.channel
      )
    ))
      return false;
  }
  return true;
}
function editorToolbar(data, actions) {
  const editor = data.editor;
  return b`<div class="editor-toolbar">
    <label><span class="sr-status">Find circuit</span><input
        type="search" placeholder="Find name or CT"
        aria-label="Find circuit by name or CT number"
        .value=${l(editor.search)}
        @input=${(event) => actions.editorSearch?.(event.target.value)} /></label
    ><span class="editor-counts"
      >${editor.meterCount} meter edits · ${editor.labelCount} name edits</span
    ><button
      class="secondary discard-edits"
      ?disabled=${!editor.hasEdits}
      @click=${() => {
    if (window.confirm(
      "Discard all unsaved meter and Home Assistant name changes?"
    ))
      actions.discardAll?.();
  }}
    >
      Discard all edits</button
    >${editor.showLive ? b`<button @click=${actions.openLive}>Live readings</button>` : A}
    ${editor.selected.length && !data.labelOnly ? b`<details>
            <summary>
              Edit ${editor.selected.length} selected CTs across boards
            </summary>
            <p>
              ${editor.selected.map((channel) => `CT${channel}`).join(", ")}.
              Names and voltage references are kept.
            </p>
            <form
              @submit=${(event) => {
    event.preventDefault();
    const values = new FormData(
      event.currentTarget
    );
    const patch = {};
    const used = String(values.get("used"));
    const role = String(values.get("role"));
    const model = String(values.get("model"));
    if (used) patch.enabled = used === "yes";
    if (role) patch.role = role;
    if (model) patch.modelId = model;
    if (Object.keys(patch).length && window.confirm(
      `Apply to CTs ${editor.selected.join(", ")}?
Used: ${used || "keep"}
Role: ${role || "keep"}
Model: ${model || "keep"}
All safety requirements still apply.`
    ))
      actions.applyBulk?.([...editor.selected], patch);
  }}
            >
              <label
                >Usage<select name="used">
                  <option value="">Keep usage</option>
                  <option value="yes">Used</option>
                  <option value="no">Unused</option>
                </select></label
              ><label
                >Role<select name="role">
                  <option value="">Keep role</option>
                  ${ROLES.filter((role) => role !== "unused").map((role) => b`<option value=${role}>${roleLabel(role)}</option>`)}
                </select></label
              ><label
                >CT model<select name="model">
                  <option value="">Keep model</option>
                  ${data.inventory.catalog.presets.map((preset) => b`<option value=${preset.model_id}>${preset.label}</option>`)}
                </select></label
              ><button type="submit">Preview bulk change</button>
            </form>
          </details>` : A}
  </div>`;
}
function applyBulkCircuitPatch(inventory, drafts, configuration, channels, patch) {
  const selected = new Set(channels);
  const next = new Map(drafts);
  const preset = patch.modelId ? inventory.catalog.presets.find((item) => item.model_id === patch.modelId) : void 0;
  if (patch.modelId && !preset)
    throw new Error("Choose a supported CT model for bulk editing.");
  for (const channel of inventory.channels) {
    if (!selected.has(channel.channel)) continue;
    const draft = next.get(channel.channel);
    if (!draft) throw new Error(`CT${channel.channel}: draft unavailable.`);
    if (preset)
      next.set(channel.channel, {
        ...draft,
        modelId: preset.model_id,
        multiplier: recommendedReportingMultiplier(preset.rated_current_a) ?? draft.multiplier,
        multiplierMode: "automatic",
        preserveExistingGain: false,
        burdenAcknowledged: false
      });
  }
  return {
    drafts: next,
    configuration: {
      ...configuration,
      channels: configuration.channels.map((channel) => {
        if (!selected.has(channel.channel)) return channel;
        const draft = next.get(channel.channel);
        const enabled = patch.enabled ?? channel.enabled;
        return {
          ...channel,
          enabled,
          role: !enabled ? "unused" : patch.role ?? (channel.role === "unused" ? "branch" : channel.role),
          ...preset ? {
            model_id: draft.modelId,
            reporting_multiplier: draft.multiplier,
            burden_output_acknowledged: false,
            custom_gain_ct: null,
            custom_label: null
          } : {}
        };
      })
    }
  };
}
const editorStyles = i$5`
  main:has(.compact-editor) h1 { margin: 0 0 6px; }
  main:has(.compact-editor) .selected-meter { margin: 0 0 10px; background: none; padding: 0; border: 0; }
  .compact-editor .name-mode { grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 0; max-width: 580px; }
  .compact-editor .name-mode legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .compact-editor .name-mode label { cursor: pointer; min-height: 44px; font-weight: 500; line-height: 1.25; border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius-small); padding: 0 8px; }
  .compact-editor .name-mode label:has(:checked) { border-color: var(--accent); color: var(--accent); }
  .editor-guides { display: flex; flex-wrap: wrap; gap: 8px; }
  .editor-guides details { margin: 0; flex: 1; min-width: 120px; }
  .editor-guides details[open] { flex: 1 0 100%; }
  .editor-guides summary { padding: 4px 10px; font-size: 13px; }
  .compact-editor .graph-status { min-height: 0; }
  .compact-editor .circuit-summary input:not([type=checkbox]), .editor-toolbar input { padding: 6px 9px; border: 1px solid var(--border); }
  .compact-editor .circuit-summary { padding: 5px 8px; }
  .compact-editor .ct-select { min-height: 44px; cursor: pointer; }
  .compact-editor .circuit-summary button { min-height: 44px; }
  .compact-editor .editor-toolbar label { max-width: 420px; }
  .editor-toolbar .discard-edits:disabled { display: none; }
  .compact-editor #board-panel { scroll-margin-bottom: 145px; }
  .compact-editor :is(input,select,button) { scroll-margin-block: 50px 140px; }
  @media(max-width: 720px) {
    main:has(.compact-editor) { padding-inline: 10px; padding-bottom: 166px; }
    main:has(.compact-editor) h1 { font-size: 20px; }
    main:has(.compact-editor) .selected-meter { font-size: 12px; }
    .compact-editor .name-mode, .compact-editor .board-tabs { font-size: 13px; }
    .compact-editor .board-tabs { gap: 6px; }
    .compact-editor .board-tabs button { padding: 5px 10px; }
    .compact-editor .editor-toolbar { flex-wrap: wrap; gap: 5px; }
    .compact-editor .editor-counts { display: none; }
    .compact-editor .editor-toolbar label { min-width: 120px; }
    .compact-editor .editor-toolbar button { font-size: 13px; padding: 6px 8px; }
    .compact-editor .circuit-summary { padding: 4px; column-gap: 4px; grid-template-columns: 52px minmax(0, 1fr) 44px 52px; }
    .compact-editor .circuit-summary small { font-size: 11px; line-height: 1.35; }
    .compact-editor .action-footer.offset-footer { position: fixed; inset: auto 0 0; width: auto; padding: 8px 10px; gap: 6px; display: flex; flex-wrap: wrap; align-items: center; }
    .compact-editor .action-footer.offset-footer button { font-size: 13px; padding: 6px; }
    .compact-editor .action-footer.offset-footer .primary { flex: 1; min-width: 100px; }
    .compact-editor .action-footer.offset-footer [data-action=skip-circuit-changes] { order: 5; width: 100%; min-height: 38px; }
    .compact-editor .editor-validation { line-height: 1.3; }
  }
  .compact-editor .ct-field-error {
    color: var(--error-color, #b3261e);
  }
  .compact-editor .ct-name-summary {
    grid-template-columns: 48px minmax(0, 1fr) 44px;
  }
  .compact-editor .action-footer.offset-footer .editor-validation {
    grid-column: 1 / -1;
  }
  .compact-editor > [data-ct-blocked-reason] {
    display: none;
  }
  .compact-editor .editor-safety summary {
    color: var(--warning-color, #a04409);
    font-size: 12px;
  }

  .physical-ct-ports {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    max-width: 240px;
    margin: 8px auto;
    padding: 10px;
    border: 2px solid var(--divider-color, #aaa);
    border-radius: 8px;
  }
  .total-goals {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .compact-editor .ct-board-map p {
    font-size: 12px;
  }

  .compact-editor [hidden] {
    display: none !important;
  }
  .editor-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin: 8px 0;
  }
  .editor-toolbar label {
    flex: 1;
    min-width: 160px;
  }
  .editor-toolbar input {
    width: 100%;
    box-sizing: border-box;
  }
  .editor-toolbar > span {
    font-size: 12px;
  }
  .editor-toolbar details {
    flex-basis: 100%;
  }
  .editor-toolbar form {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .compact-editor .ct-header {
    display: none;
  }
  .compact-editor .ct-row {
    grid-template-columns: max-content max-content minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1fr);
  }
  .compact-editor .ct-row .mobile-label { display: block; color: var(--muted); font-size: 12px; font-weight: 700; }
  .compact-editor .ct-index, .compact-editor .ct-row > .check-row { align-self: center; }
  @media (max-width: 720px) {
    .compact-editor .ct-row { grid-template-columns: max-content minmax(0, 1fr); }
    .compact-editor .ct-row > :nth-child(n+3) { grid-column: 1 / -1; }
  }
  .compact-editor .ct-window {
    max-height: none;
    overflow: visible;
  }
  .circuit-summary {
    display: grid;
    grid-template-columns: 62px minmax(0, 1fr) 44px 52px;
    align-items: center;
    gap: 6px;
    padding: 7px 0;
    border-bottom: 1px solid var(--divider-color, #ddd);
  }
  .circuit-summary label {
    min-width: 0;
  }
  .circuit-summary input:not([type="checkbox"]) {
    box-sizing: border-box;
    width: 100%;
    min-height: 36px;
  }
  .circuit-summary small {
    display: block;
    font-size: 12px;
    color: var(--secondary-text-color, #666);
    line-height: 1.4;
  }
  .circuit-summary button {
    min-width: 0;
    padding: 3px;
    font-size: 12px;
    min-height: 36px;
  }
  .ct-select {
    display: flex;
    gap: 3px;
    align-items: center;
    font-size: 12px;
  }
  .editor-totals-summary {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px 0;
  }
  .editor-totals-summary span {
    flex: 1 1 180px;
    font-size: 13px;
  }
  .editor-validation {
    flex-basis: 100%;
    font-size: 13px;
  }
  .compact-editor .action-footer {
    position: fixed;
    bottom: 0;
    background: var(--surface, var(--card-background-color, white));
    z-index: 3;
    padding: 10px 32px;
  }
  main:has(.compact-editor) { padding-bottom: 175px; }
  .compact-editor .board-tabs {
    overflow-x: auto;
    flex-wrap: nowrap;
  }
  .compact-editor .board-tabs button {
    flex-shrink: 0;
  }
  .totals-validation {
    grid-column: 1 / -1;
    flex-basis: 100%;
  }
  .totals-screen .action-footer {
    flex-wrap: wrap;
    gap: 8px;
  }
  @media (max-width: 600px) {
    .compact-editor .action-footer.offset-footer {
      grid-template-columns: 1fr auto;
    }
    .compact-editor .action-footer button {
      min-width: 0;
      padding-inline: 8px;
    }
    .compact-editor .info-band,
    .compact-editor .warning-band {
      font-size: 12px;
      padding: 6px 8px;
      margin: 6px 0;
    }
    .compact-editor .ct-table {
      min-width: 0;
    }
    .circuit-expanded {
      padding: 8px;
      background: var(--secondary-background-color, #f5f5f5);
    }
  }
`;
const formatNumber = (value) => value.toFixed(2);
function calibrationProgress(referenceReady, stability2, result, _plan = "full") {
  const labels = ["Set reference", "Check stability", "Run calibration", "Verify gain"];
  const complete = [referenceReady, Boolean(stability2?.stable), Boolean(result), Boolean(result?.gain_evidence)];
  const active = complete.findIndex((value) => !value);
  return b`<ol class="progress-steps">${labels.map((label, index) => b`<li
    class=${complete[index] ? "complete" : index === active ? "active" : "pending"}><span
      class="progress-number">${index + 1}</span><span>${label}</span></li>`)}</ol>`;
}
function calibrationSourceEvidence(session2, instanceIds, target, completedInstanceIds) {
  const sources = Object.entries(session2?.calibration_sources ?? {}).filter(([instance]) => instanceIds.includes(instance));
  return b`<section class="measurement-evidence calibration-source" aria-label=${`${target} calibration source`}>
    <h3>Active gain source</h3>
    <p>${sources.length ? [...new Set(sources.map(([, source]) => source === "flash" ? "Saved flash" : source === "configuration" ? "Configuration" : "Unknown"))].join(", ") : "Unavailable"}</p>
    <details><summary>Calibration source details</summary>
    ${sources.length ? b`<table><thead><tr><th>Chip</th><th>Active gain source</th><th>${target} calibrated this session</th></tr></thead><tbody>
      ${sources.map(([instance, source]) => b`<tr><td>${instance}</td><td>${source === "flash" ? "Saved flash" : source === "configuration" ? "Configuration" : "Unknown"}</td><td>${completedInstanceIds.has(instance) ? "Yes" : "No"}</td></tr>`)}
    </tbody></table><p>ATM90E32 stores voltage and current gains together. Active source does not mean this step completed.</p>` : b`<p>Calibration source is not available.</p>`}
    </details>
  </section>`;
}
function stabilityEvidence(result, labels) {
  if (!result) return A;
  const unit = result.target === "voltage" ? "V" : "A";
  return b`<section class="measurement-evidence" aria-label=${`${result.target} ${result.target_id} stability evidence`}>
    <details><summary>Stability samples</summary><h3>Stability evidence · ${result.target_id}</h3>
    ${result.windows.map((window2, index) => b`<dl>
      <div><dt>${labels?.[index] ?? (result.target === "voltage" ? `V${index % 3 + 1}` : `A${index + 1}`)}</dt>
        <dd>${window2.samples.map((value) => `${formatNumber(value)} ${unit}`).join(", ")}</dd></div>
    </dl>`)}
    </details>
  </section>`;
}
function calibrationEvidence(result) {
  if (!result) return A;
  return b`<section class="measurement-evidence" aria-label="Calibration evidence">
    <details><summary>Technical details</summary><h3>Calibration iteration ${result.iteration}</h3>
    <dl>
      <div><dt>Backend state</dt><dd>${result.state}</dd></div>
      <div><dt>Changed channels</dt><dd>${result.changed_channels.join(", ") || "None"}</dd></div>
      <div><dt>Before</dt><dd>${result.before_values.map(formatNumber).join(", ") || "Unavailable"}</dd></div>
      <div><dt>Expected reading from gain change</dt><dd>${result.after_values.map(formatNumber).join(", ") || "Unavailable"}</dd></div>
      <div><dt>Error</dt><dd>${result.error_percent_values.map((value) => `${formatNumber(value)}%`).join(", ") || "Unavailable"}</dd></div>
      <div><dt>Restore evidence</dt><dd>${result.restore_evidence ? "Available" : "Unavailable"}</dd></div>
    </dl>
    ${result.gain_evidence ? b`<h4>Gain evidence · ${result.gain_evidence.instance_id ?? "Unknown chip"}</h4>
      <table class="gain-evidence"><thead><tr><th>Phase</th><th>Measured V</th><th>Measured A</th><th>Reference V</th><th>Reference A</th><th>Voltage gain</th><th>Current gain</th></tr></thead><tbody>
        ${result.gain_evidence.phases?.map((phase) => b`<tr><td>${phase.phase}</td><td>${formatNumber(phase.measured_voltage)}</td><td>${formatNumber(phase.measured_current)}</td><td>${formatNumber(phase.reference_voltage)}</td><td>${formatNumber(phase.reference_current)}</td><td>${phase.old_voltage_gain} → ${phase.new_voltage_gain}</td><td>${phase.old_current_gain} → ${phase.new_current_gain}</td></tr>`) ?? A}
      </tbody></table><p>Saved in flash: ${result.gain_evidence.flash_saved ? "Yes" : "No"}</p>` : b`<p>Gain evidence unavailable.</p>`}
    </details>
  </section>`;
}
function currentStep(topology2, inventory, session2, channel, references, reportingMultiplier, stability2, result, completedInstanceIds, select, setReference, setReportingMultiplier, check, calibrate, reconnect, cancel, busy = false, calibrationAvailable = true, visual, disabledChannels) {
  const ctCount = topology2?.ct_count ?? inventory?.channels.length ?? 6;
  const board = Math.floor((channel - 1) / 6);
  const group = Math.floor((channel - 1) / 3);
  const first = group * 3 + 1;
  const channels = Array.from({ length: 3 }, (_2, index) => first + index).filter((value) => value <= ctCount && !disabledChannels?.has(value));
  const recovery = session2?.gain_recovery?.target === "current" ? session2.gain_recovery : null;
  const recoveryChannels = recovery?.results[0]?.changed_channels;
  const selected = channels.filter((value) => (!recoveryChannels || recoveryChannels.includes(value)) && (references.get(value) ?? 0) > 0);
  const sourceIds = board === 0 ? ["meter_main1", "meter_main2"] : [`addon${board}_1`, `addon${board}_2`];
  const multiplierRequired = inventory === null;
  const multiplierValid = reportingMultiplier !== null && [1, 2, 4, 8].includes(reportingMultiplier);
  const referenceReady = selected.length > 0 && (!multiplierRequired || multiplierValid);
  return b`
    <section class="step-content calibration-step" aria-labelledby="step-heading">
      ${calibrationProgress(referenceReady, stability2, result, session2?.calibration_plan ?? "full")}
      <div class="board-tabs" role="tablist" aria-label="Calibration boards">
        ${Array.from({ length: Math.ceil(ctCount / 6) }, (_2, index) => b`<button ?disabled=${busy || recovery} role="tab"
          id=${`current-board-tab-${index}`} aria-controls="current-board-panel"
          aria-selected=${index === board} tabindex=${index === board ? "0" : "-1"}
          @keydown=${(event) => moveTab(event, index)}
          @click=${() => select(index * 6 + 1)}>${index === 0 ? "Main Board" : `Add-on ${index}`}</button>`)}
      </div>
      <div id="current-board-panel" role="tabpanel" aria-labelledby=${`current-board-tab-${board}`}>
      <div class="target-tabs" aria-label="Current calibration groups">
        ${[0, 1].map((offset) => {
    const value = board * 6 + offset * 3 + 1;
    return b`<button
          ?disabled=${busy || recovery} aria-pressed=${value === first} @click=${() => select(value)}>Group ${board * 2 + offset + 1}</button>`;
  })}
      </div>
      <h2>Calibrate CT${first}–CT${first + 2}</h2>
      ${channels.length ? "" : b`<p>No enabled CTs in this group. Choose another group to calibrate.</p>`}
      <p>Leave blank to keep existing gains. Select references only for channels to calibrate.</p>
      ${visualCalibration(visual)}
      ${calibrationSourceEvidence(session2, sourceIds, "Current", completedInstanceIds)}
      <div class="reference-block">
        ${channels.map((value) => b`<label>CT${value} · ${inventory?.channels.find((item) => item.channel === value)?.name ?? "Unnamed circuit"} reference (A)
          <input data-current-reference=${value} aria-label=${`CT${value} reference`} type="number" min="0.01" step="0.01"
            ?disabled=${recoveryChannels && !recoveryChannels.includes(value)}
            .value=${references.has(value) ? String(references.get(value)) : ""}
            @input=${(event) => {
    const input = event.target;
    setReference(value, input.value === "" ? null : Number(input.value));
  }} /></label>`)}
      ${multiplierRequired ? b`<label>Reporting multiplier <select data-role="reporting-multiplier" required @change=${(event) => {
    const value = Number(event.target.value);
    setReportingMultiplier(value || null);
  }}><option value="" ?selected=${reportingMultiplier === null}>Choose multiplier</option>${[1, 2, 4, 8].map((value) => b`<option value=${value} ?selected=${reportingMultiplier === value}>${value}</option>`)}</select></label><p>ESPHome source editing is unavailable, so the multiplier cannot be read from authoritative config. Choose it.</p>` : ""}
      </div>
      <div class="calibration-actions"><button class="secondary" @click=${check} ?disabled=${busy || !calibrationAvailable || !referenceReady}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Loading live current data…` : "Check stability"}</button>
        <button class="primary" @click=${calibrate} ?disabled=${busy || !calibrationAvailable || !referenceReady || !stability2?.stable || (result?.iteration ?? 0) >= 3 || Boolean(result && !result.retry_allowed && result.iteration > 0)}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Calibrating current…` : result?.retry_allowed ? "Retry current calibration" : "Calibrate current"}</button></div>
      ${stability2 ? b`<div class=${stability2.stable ? "success-band" : "warning-band"} role="status">${stability2.stable ? "Stable and ready for calibration." : stability2.windows.length ? "Data is changing too much; keep the load steady." : "Waiting for live data…"}</div>` : ""}
      ${stabilityEvidence(stability2, selected.map((value) => `CT${value}`))}
      ${result?.state === "applied_pending_restart_verification" ? b`<div class="success-band" role="status">Current calibration complete for ${result.changed_channels.map((value) => `CT${value}`).join(", ") || "no changed channels"}.</div>` : ""}
      ${calibrationEvidence(result)}
      ${recovery || result?.state.includes("indeterminate") ? b`<aside class="recovery-panel" role="status"><strong>${result?.state.includes("indeterminate") ? "Calibration outcome indeterminate" : "Calibration outside tolerance"}</strong><p>${result?.retry_allowed ? "Enter the references for the affected CTs and check stability before retrying." : "No automatic retry will be made."}</p><button class="secondary" ?disabled=${busy} @click=${reconnect}>Reconnect and inspect</button><button class="danger" ?disabled=${busy} @click=${cancel}>Cancel session</button></aside>` : ""}
      </div>
    </section>
  `;
}
const FEATURES = [
  ["power_quality", "Power quality sensors"],
  ["status_fields", "Status fields"]
];
const newInstallPackageOptions = (addonCount) => ({
  power_quality: Array(addonCount + 1).fill(false),
  status_fields: [true, ...Array(addonCount).fill(false)]
});
const resizePackageOptions = (options, addonCount) => {
  const defaults = newInstallPackageOptions(addonCount);
  return {
    power_quality: defaults.power_quality.map((value, index) => options.power_quality[index] ?? value),
    status_fields: defaults.status_fields.map((value, index) => options.status_fields[index] ?? value)
  };
};
function packageOptions(options, change, capabilities = []) {
  const capability = (feature, board) => capabilities.find((item) => item.feature === feature && item.board_index === board);
  const reason = (feature, board) => {
    const item = capability(feature, board);
    if (!item) return null;
    if (item.state === "already_present") return "Already included";
    if (item.state === "available_to_prepare") return "Can be prepared";
    return item.reason_code === "unsupported_package_source" ? "Read-only: unsupported package source" : item.reason_code === "ambiguous_package_source" ? "Read-only: multiple package sources" : "Read-only: package source cannot be managed safely";
  };
  return b`<section class="package-options" aria-labelledby="package-options-heading">
    <h2 id="package-options-heading">Optional meter fields</h2>
    <p>Choose boards for additional firmware measurements.</p>
    <p>Power quality adds reactive power, apparent power, and power factor for each used CT in CircuitSetup Energy Analyzer. Status diagnostics use the native API and are off by default in Home Assistant.</p>
    <table class="package-options-table">
      <thead><tr><th scope="col">Board</th>${FEATURES.map(([_feature, label]) => b`<th scope="col">${label}</th>`)}</tr></thead>
      <tbody>
        <tr><th scope="row">All boards</th>${FEATURES.map(([feature, label]) => {
    const states = options[feature];
    const all = states.every(Boolean);
    const blocked = states.some((_state, board) => capability(feature, board)?.state === "cannot_safely_manage");
    return b`<td><input type="checkbox" data-all-feature=${feature} aria-label=${`All boards ${label}`}
            ?disabled=${blocked} title=${blocked ? "Some boards are read-only" : ""}
            .checked=${all} .indeterminate=${states.some(Boolean) && !all}
            @change=${(event) => change({
      ...options,
      [feature]: states.map(() => event.currentTarget.checked)
    })} /></td>`;
  })}</tr>
        ${options.power_quality.map((_enabled, board) => b`<tr>
          <th scope="row">${board === 0 ? "Main board" : `Add-on ${board}`}</th>
          ${FEATURES.map(([feature, label]) => {
    const disabled = capability(feature, board)?.state === "cannot_safely_manage";
    const status = reason(feature, board);
    return b`<td><input type="checkbox" data-feature=${feature} data-board=${board}
            aria-label=${`${board === 0 ? "Main board" : `Add-on ${board}`} ${label}`} .checked=${options[feature][board] ?? false}
            ?disabled=${disabled} title=${status ?? ""}
            @change=${(event) => change({
      ...options,
      [feature]: options[feature].map((value, index) => index === board ? event.currentTarget.checked : value)
    })} /></td>`;
  })}
        </tr>`)}
      </tbody>
    </table>
  </section>`;
}
const SYSTEMS = [
  ["split_phase_120_240", "Split phase 120/240 V"],
  ["single_phase_230", "Single phase 230 V"],
  ["three_phase", "Three phase"],
  ["custom", "Custom"]
];
const INTERVALS = [1, 2, 5, 10, 30, 60];
const intervalImpact = (interval) => interval <= 5 ? "1–5 seconds: high traffic." : interval === 10 ? null : interval >= 30 ? "30–60 seconds: lower traffic; calibration takes longer." : "This interval affects traffic and calibration time.";
function meterSettingsStep(draft, catalog, acknowledged, update, setProfile, setFrequency, setNominalVoltage, setAcknowledged, back, continueToCircuits, boardPackages = null, setBoardPackages = () => void 0, profileConfirmed = true, setProfileConfirmed = () => void 0, mode = "helper_managed", packageCapabilities2 = []) {
  const multiReference = draft.voltage_references.length > 1;
  const primaryReference = draft.voltage_references[0];
  const fixedNominalVoltage = draft.electrical_system === "split_phase_120_240" ? 120 : draft.electrical_system === "single_phase_230" ? 230 : null;
  const valid = profileConfirmed && Boolean(draft.friendly_name.trim()) && draft.voltage_references.every((reference) => reference.label.trim() && reference.phase_label.trim() && Number.isFinite(reference.nominal_voltage_v) && reference.nominal_voltage_v >= 1 && reference.nominal_voltage_v <= 600 && Number.isInteger(reference.gain_voltage) && reference.gain_voltage >= 1 && reference.gain_voltage <= 65535 && reference.group_keys.length) && (!multiReference || acknowledged);
  const blockedReason = !profileConfirmed ? "Confirm the electrical profile and frequency." : !draft.friendly_name.trim() ? "Enter a friendly name." : multiReference && !acknowledged ? "Confirm that you prepared the separate voltage references." : !valid ? "Complete each voltage reference: label, phase, voltage (1–600 V), gain (1–65535), and assigned group." : "";
  const patch = (change) => {
    setAcknowledged(false);
    update({ ...draft, ...change });
  };
  const setTransformer = (referenceId, model) => {
    const preset = catalog.presets.find((item) => item.model_id === model);
    patch({ voltage_references: draft.voltage_references.map((item) => item.reference_id === referenceId ? { ...item, transformer_model_id: model, gain_voltage: preset?.default_gain_voltage ?? item.gain_voltage } : item) });
  };
  const moveGroup = (group, referenceId, select) => {
    const source = draft.voltage_references.find((reference) => reference.group_keys.includes(group));
    const target = draft.voltage_references.find((reference) => reference.reference_id === referenceId);
    if (!source || !target || source === target) return;
    const replacement = source.group_keys.length === 1 ? target.group_keys[0] : void 0;
    if (replacement && !window.confirm(`Moving ${group} would empty ${source.label || source.reference_id}. Confirm the disclosed swap with ${replacement}.`)) {
      select.value = source.reference_id;
      return;
    }
    patch({ voltage_references: draft.voltage_references.map((reference) => ({
      ...reference,
      group_keys: reference === source ? replacement ? [replacement] : reference.group_keys.filter((key) => key !== group) : reference === target ? [...reference.group_keys.filter((key) => key !== replacement), group] : reference.group_keys
    })) });
  };
  const addableGroups = draft.voltage_references.flatMap((reference) => reference.group_keys.length > 1 ? reference.group_keys : []);
  const addReference = (event) => {
    const select = event.currentTarget.parentElement?.querySelector("[data-new-reference-group]");
    const group = select?.value;
    const source = draft.voltage_references.find((reference) => group && reference.group_keys.includes(group));
    if (!group || !source || source.group_keys.length < 2) return;
    const ids = new Set(draft.voltage_references.map((reference) => reference.reference_id));
    let suffix = 2;
    while (ids.has(`reference-${suffix}`)) suffix++;
    const referenceId = `reference-${suffix}`;
    patch({ voltage_layout: "multi_reference", voltage_references: [
      ...draft.voltage_references.map((reference) => reference === source ? { ...reference, group_keys: reference.group_keys.filter((key) => key !== group) } : reference),
      { ...source, reference_id: referenceId, label: `Reference ${suffix}`, phase_label: String(suffix), group_keys: [group] }
    ] });
  };
  const removeReference = (referenceId) => {
    const source = draft.voltage_references.find((reference) => reference.reference_id === referenceId);
    const target = draft.voltage_references.find((reference) => reference.reference_id !== referenceId);
    if (!source || !target || !window.confirm(`Remove ${source.label || source.reference_id} and reassign ${source.group_keys.join(", ")} to ${target.label || target.reference_id}?`)) return;
    const references = draft.voltage_references.filter((reference) => reference !== source).map((reference) => reference === target ? { ...reference, group_keys: [...reference.group_keys, ...source.group_keys].sort() } : reference);
    patch({ voltage_layout: references.length === 1 ? "standard" : "multi_reference", voltage_references: references });
  };
  return b`
    <section class="step-content meter-settings-step" aria-labelledby="step-heading">
      <h2>Meter settings</h2>
      <p>Edit the draft, then review Circuits &amp; CTs. Apply saves; Compile and Install send it to the meter.</p>
      ${mode === "legacy_editable" ? b`<p class="warning-band" role="status">Existing profile identity is missing. Confirm it before continuing.</p>` : A}
      <div class="meter-settings-grid">
        <label>Friendly name <input aria-label="Friendly name" maxlength="64" .value=${draft.friendly_name}
          @input=${(event) => patch({ friendly_name: event.target.value })} /></label>
        <label>Electrical system <select aria-label="Electrical system" .value=${draft.electrical_system}
          @change=${(event) => setProfile(event.target.value)}>${SYSTEMS.map(([value, label]) => b`<option value=${value}>${label}</option>`)}</select></label>
        <label>Line frequency (N. America: 60Hz) <select aria-label="Line frequency" .value=${String(draft.line_frequency_hz)}
          @change=${(event) => setFrequency(Number(event.target.value))}>${[50, 60].map((value) => b`<option value=${value} ?selected=${draft.line_frequency_hz === value}>${value} Hz</option>`)}</select></label>
        <label>Reporting interval (default: 10 seconds) <select aria-label="Reporting interval" .value=${String(draft.update_interval_s)}
          @change=${(event) => patch({ update_interval_s: Number(event.target.value) })}>${INTERVALS.map((value) => b`<option value=${value} ?selected=${draft.update_interval_s === value}>${value} seconds</option>`)}</select></label>
        <label>Transformer <select aria-label=${`${primaryReference.reference_id} transformer`} .value=${primaryReference.transformer_model_id}
          @change=${(event) => setTransformer(primaryReference.reference_id, event.target.value)}>
          ${catalog.presets.map((preset) => b`<option value=${preset.model_id}>${preset.label}</option>`)}
          <option value="custom">Custom starting gain</option>
          ${primaryReference.transformer_model_id !== "custom" && !catalog.presets.some((preset) => preset.model_id === primaryReference.transformer_model_id) ? b`<option value=${primaryReference.transformer_model_id}>${primaryReference.transformer_model_id}</option>` : ""}</select></label>
        ${fixedNominalVoltage === null ? A : b`<p class="fixed-nominal-voltage">Nominal voltage: ${fixedNominalVoltage} V (fixed for this electrical system).</p>`}
      </div>
      ${intervalImpact(draft.update_interval_s) ? b`<p class="info-band" role="status">${intervalImpact(draft.update_interval_s)}</p>` : A}
      <h3>Voltage references</h3>
      <p class="info-band">Match this voltage-reference setup to the meter's physical wiring. By default, the main-board reference applies to every board.</p>
      <div class="required-voltage-fields">${draft.voltage_references.map((reference) => b`<div aria-label=${`${reference.label || reference.reference_id} required voltage settings`}>            ${["three_phase", "custom"].includes(draft.electrical_system) ? b`<label>Nominal voltage <input aria-label=${`${reference.reference_id} nominal voltage`} type="number" min="1" max="600" step="0.1" .value=${String(reference.nominal_voltage_v)}
              @input=${(event) => setNominalVoltage(reference.reference_id, Number(event.target.value))} /></label>` : A}
            ${reference.transformer_model_id !== "custom" ? b`<p>Starting gain: ${reference.gain_voltage}</p>` : b`<label>Custom voltage gain <input aria-label=${`${reference.reference_id} custom voltage gain`} type="number" min="1" max="65535" step="1" .value=${String(reference.gain_voltage)}
              @input=${(event) => patch({ voltage_references: draft.voltage_references.map((item) => item.reference_id === reference.reference_id ? { ...item, gain_voltage: Number(event.target.value) } : item) })} /></label>`}</div>`)}</div>
      <details class="advanced-voltage-options" data-section="advanced-voltage-options" ?open=${draft.voltage_references.some((reference) => !reference.label.trim() || !reference.phase_label.trim() || !reference.group_keys.length)}><summary>Advanced voltage options</summary><div class="voltage-options-content"><div class="voltage-reference-cards">${draft.voltage_references.map((reference) => b`
        <section class="voltage-reference-card" aria-label=${`${reference.label} voltage reference`}>
          <div class="voltage-reference-column">
            <label>Label <input aria-label=${`${reference.reference_id} label`} maxlength="64" .value=${reference.label}
              @input=${(event) => patch({ voltage_references: draft.voltage_references.map((item) => item.reference_id === reference.reference_id ? { ...item, label: event.target.value } : item) })} /></label>
            ${reference !== primaryReference ? b`<label>Transformer <select aria-label=${`${reference.reference_id} transformer`} .value=${reference.transformer_model_id}
              @change=${(event) => setTransformer(reference.reference_id, event.target.value)}>
              ${catalog.presets.map((preset) => b`<option value=${preset.model_id}>${preset.label}</option>`)}
              <option value="custom">Custom starting gain</option>
              ${reference.transformer_model_id !== "custom" && !catalog.presets.some((preset) => preset.model_id === reference.transformer_model_id) ? b`<option value=${reference.transformer_model_id}>${reference.transformer_model_id}</option>` : ""}</select></label>` : A}

          </div>
          <div class="voltage-reference-column voltage-phase-column">
            <label>Phase label <input aria-label=${`${reference.reference_id} phase label`} aria-describedby=${`${reference.reference_id}-phase-help`} maxlength="64" .value=${reference.phase_label}
              @input=${(event) => patch({ voltage_references: draft.voltage_references.map((item) => item.reference_id === reference.reference_id ? { ...item, phase_label: event.target.value } : item) })} /><small id=${`${reference.reference_id}-phase-help`}>Names the supply phase in Configuration review, e.g. L1, L2, or A. It does not change wiring or assign CT groups.</small></label>
          </div>
          ${draft.voltage_references.length > 1 ? b`<button class="secondary" aria-label=${`Remove ${reference.reference_id} voltage reference`} @click=${() => removeReference(reference.reference_id)}>Remove reference</button>` : ""}
        </section>`)}
      </div>
      ${addableGroups.length ? b`<div class="reference-block"><label>Group transferred to new reference <select data-new-reference-group aria-label="Group transferred to new reference" aria-describedby="new-reference-help">${addableGroups.map((group) => b`<option value=${group}>${group}</option>`)}</select></label><p id="new-reference-help">Choose the physical CT group, then click Add voltage reference. The new reference copies current settings and takes over the group. Match its settings to the separate voltage wiring.</p><button class="secondary" data-action="add-voltage-reference" @click=${addReference}>Add voltage reference</button></div>` : ""}
      <h3>Voltage group assignment</h3>
      <p id="voltage-assignment-help">Each group has three CT channels and one voltage reference. Changes update the draft. Moving the last group requires a confirmed swap. Review in Circuits &amp; CTs, then Apply. Compile and Install activate assignments on the meter.</p>
      <div class="meter-settings-grid">${draft.voltage_references.flatMap((reference) => reference.group_keys).sort().map((group) => b`<label>${group}<select aria-label=${`${group} voltage reference`} aria-describedby="voltage-assignment-help" .value=${draft.voltage_references.find((reference) => reference.group_keys.includes(group))?.reference_id ?? ""}
        @change=${(event) => moveGroup(group, event.target.value, event.target)}>${draft.voltage_references.map((reference) => b`<option value=${reference.reference_id}>${reference.label || reference.reference_id}</option>`)}</select></label>`)}</div>
      </div>
      </details>
      ${multiReference ? b`<label class="check-row"><input type="checkbox" aria-label="Multi-reference preparation acknowledgement" .checked=${acknowledged}
        @change=${(event) => setAcknowledged(event.target.checked)} />I prepared the separate voltage references.</label>` : ""}
      <details data-section="advanced-meter-settings"><summary>Advanced meter settings</summary>
      <div class="voltage-options-content">
      ${boardPackages ? packageOptions(boardPackages, setBoardPackages, packageCapabilities2) : ""}
      </div></details>
      <label class="check-row"><input type="checkbox" aria-label="Confirm electrical profile" .checked=${profileConfirmed}
        @change=${(event) => setProfileConfirmed(event.target.checked)} />I confirm the electrical profile and frequency.</label>
      ${blockedReason ? b`<p data-meter-blocked-reason class="warning-band" role="status">${blockedReason}</p>` : A}
      <footer class="action-footer"><button class="secondary" @click=${back}>Back</button><button class="primary" data-action="continue-meter-settings" ?disabled=${!valid} @click=${continueToCircuits}>Continue to Circuits & CTs</button></footer>
    </section>
  `;
}
const s$1 = (i4, t2) => {
  const e2 = i4._$AN;
  if (void 0 === e2) return false;
  for (const i5 of e2) i5._$AO?.(t2, false), s$1(i5, t2);
  return true;
}, o = (i4) => {
  let t2, e2;
  do {
    if (void 0 === (t2 = i4._$AM)) break;
    e2 = t2._$AN, e2.delete(i4), i4 = t2;
  } while (0 === e2?.size);
}, r = (i4) => {
  for (let t2; t2 = i4._$AM; i4 = t2) {
    let e2 = t2._$AN;
    if (void 0 === e2) t2._$AN = e2 = /* @__PURE__ */ new Set();
    else if (e2.has(i4)) break;
    e2.add(i4), c$1(t2);
  }
};
function h$1(i4) {
  void 0 !== this._$AN ? (o(this), this._$AM = i4, r(this)) : this._$AM = i4;
}
function n$1(i4, t2 = false, e2 = 0) {
  const r2 = this._$AH, h2 = this._$AN;
  if (void 0 !== h2 && 0 !== h2.size) if (t2) if (Array.isArray(r2)) for (let i5 = e2; i5 < r2.length; i5++) s$1(r2[i5], false), o(r2[i5]);
  else null != r2 && (s$1(r2, false), o(r2));
  else s$1(this, i4);
}
const c$1 = (i4) => {
  i4.type == t.CHILD && (i4._$AP ??= n$1, i4._$AQ ??= h$1);
};
class f extends i$1 {
  constructor() {
    super(...arguments), this._$AN = void 0;
  }
  _$AT(i4, t2, e2) {
    super._$AT(i4, t2, e2), r(this), this.isConnected = i4._$AU;
  }
  _$AO(i4, t2 = true) {
    i4 !== this.isConnected && (this.isConnected = i4, i4 ? this.reconnected?.() : this.disconnected?.()), t2 && (s$1(this, i4), o(this));
  }
  setValue(t2) {
    if (r$1(this._$Ct)) this._$Ct._$AI(t2, this);
    else {
      const i4 = [...this._$Ct._$AH];
      i4[this._$Ci] = t2, this._$Ct._$AI(i4, this, 0);
    }
  }
  disconnected() {
  }
  reconnected() {
  }
}
class s {
  constructor(t2) {
    this.G = t2;
  }
  disconnect() {
    this.G = void 0;
  }
  reconnect(t2) {
    this.G = t2;
  }
  deref() {
    return this.G;
  }
}
class i3 {
  constructor() {
    this.Y = void 0, this.Z = void 0;
  }
  get() {
    return this.Y;
  }
  pause() {
    this.Y ??= new Promise((t2) => this.Z = t2);
  }
  resume() {
    this.Z?.(), this.Y = this.Z = void 0;
  }
}
const n2 = (t2) => !n$2(t2) && "function" == typeof t2.then, h = 1073741823;
class c extends f {
  constructor() {
    super(...arguments), this._$Cwt = h, this._$Cbt = [], this._$CK = new s(this), this._$CX = new i3();
  }
  render(...s2) {
    return s2.find((t2) => !n2(t2)) ?? E;
  }
  update(s2, i4) {
    const e2 = this._$Cbt;
    let r2 = e2.length;
    this._$Cbt = i4;
    const o2 = this._$CK, c2 = this._$CX;
    this.isConnected || this.disconnected();
    for (let t2 = 0; t2 < i4.length && !(t2 > this._$Cwt); t2++) {
      const s3 = i4[t2];
      if (!n2(s3)) return this._$Cwt = t2, s3;
      t2 < r2 && s3 === e2[t2] || (this._$Cwt = h, r2 = 0, Promise.resolve(s3).then(async (t3) => {
        for (; c2.get(); ) await c2.get();
        const i5 = o2.deref();
        if (void 0 !== i5) {
          const e3 = i5._$Cbt.indexOf(s3);
          e3 > -1 && e3 < i5._$Cwt && (i5._$Cwt = e3, i5.setValue(t3));
        }
      }));
    }
    return E;
  }
  disconnected() {
    this._$CK.disconnect(), this._$CX.pause();
  }
  reconnected() {
    this._$CK.reconnect(this), this._$CX.resume();
  }
}
const m = e(c);
const ESP_WEB_INSTALLER_BASE_URL = "https://circuitsetup.github.io/ESPWebInstaller/";
const INDEX_URL = new URL("manifests/firmware_index.json", ESP_WEB_INSTALLER_BASE_URL).href;
const MAX_PAYLOAD_BYTES = 256 * 1024;
const MAX_PRODUCTS = 100;
const MAX_VERSIONS = 20;
const MAX_STRING_LENGTH = 160;
const FETCH_TIMEOUT_MS = 1e4;
const PRODUCT_ID = /^[a-z0-9][a-z0-9_-]{0,127}$/;
const VERSION = /^[0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2}(?:-[A-Za-z0-9.-]+)?$/;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/;
function fail(message) {
  throw new Error(`Invalid firmware index: ${message}`);
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isSafeText(value) {
  return typeof value === "string" && value.length <= MAX_STRING_LENGTH && !CONTROL.test(value);
}
function assertProductId(productId) {
  if (!PRODUCT_ID.test(productId)) throw new Error("Invalid firmware product ID");
}
function assertVersion(version) {
  if (!VERSION.test(version) || version.length > MAX_STRING_LENGTH || CONTROL.test(version)) {
    throw new Error("Invalid firmware version");
  }
}
function encodedLength(value) {
  return new TextEncoder().encode(value).byteLength;
}
function parseFirmwareIndex(value) {
  if (!Array.isArray(value)) fail("top level must be an array");
  if (encodedLength(JSON.stringify(value)) > MAX_PAYLOAD_BYTES) fail("payload is too large");
  if (value.length > MAX_PRODUCTS) fail("too many products");
  const productIds = /* @__PURE__ */ new Set();
  return value.map((candidate) => {
    if (!isRecord(candidate) || Object.keys(candidate).length !== 3 || !Object.hasOwn(candidate, "productId") || !Object.hasOwn(candidate, "name") || !Object.hasOwn(candidate, "versions")) {
      fail("invalid product");
    }
    const { productId, name, versions } = candidate;
    if (!isSafeText(productId) || !isSafeText(name) || !Array.isArray(versions)) fail("invalid product fields");
    assertProductId(productId);
    if (productIds.has(productId)) fail("duplicate product ID");
    productIds.add(productId);
    if (versions.length > MAX_VERSIONS) fail("too many versions");
    const seenVersions = /* @__PURE__ */ new Set();
    return {
      productId,
      name,
      versions: versions.map((versionEntry) => {
        if (!isRecord(versionEntry) || Object.keys(versionEntry).length !== 1 || !Object.hasOwn(versionEntry, "version") || !isSafeText(versionEntry.version)) {
          fail("invalid version");
        }
        assertVersion(versionEntry.version);
        if (seenVersions.has(versionEntry.version)) fail("duplicate version");
        seenVersions.add(versionEntry.version);
        return { version: versionEntry.version };
      })
    };
  });
}
async function fetchFirmwareIndex(fetchImpl = globalThis.fetch, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, FETCH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(INDEX_URL, { cache: "no-cache", mode: "cors", signal: controller.signal });
    if (!response.ok) throw new Error(`Firmware index request failed (${response.status})`);
    const body = await response.text();
    if (encodedLength(body) > MAX_PAYLOAD_BYTES) fail("payload is too large");
    return parseFirmwareIndex(JSON.parse(body));
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
function resolveMeterProductIds(addonCount, connectionType) {
  if (!Number.isInteger(addonCount) || addonCount < 0 || addonCount > 6) return [];
  const base = addonCount === 0 ? "6chan_energy_meter_main" : addonCount === 1 ? "6chan_energy_meter_1-addon" : `6chan_energy_meter_${addonCount}-addons`;
  if (connectionType === "wifi") return [addonCount === 0 ? `${base}_board` : base];
  if (connectionType === "ethernet_lilygo") return [`${base}_ethernet`];
  if (addonCount === 0) return [`${base}_ethernet_waveshare`, `${base}_ethernet_ws`];
  return [`${base}_ethernet_waveshare`];
}
function compareVersions(a2, b2) {
  const parse = (version) => version.split(/[-.]/).map((part) => Number.isNaN(Number(part)) ? part : Number.parseInt(part, 10));
  const left = parse(a2);
  const right = parse(b2);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const aPart = left[index];
    const bPart = right[index];
    if (aPart === void 0) return -1;
    if (bPart === void 0) return 1;
    if (aPart > bPart) return -1;
    if (aPart < bPart) return 1;
  }
  return 0;
}
function resolveFirmwareOptions(index, addonCount, connectionType) {
  const options = /* @__PURE__ */ new Map();
  for (const productId of resolveMeterProductIds(addonCount, connectionType)) {
    const product = index.find((entry) => entry.productId === productId);
    for (const entry of product?.versions ?? []) {
      if (!options.has(entry.version)) options.set(entry.version, { productId, version: entry.version });
    }
  }
  return [...options.values()].sort((a2, b2) => compareVersions(a2.version, b2.version));
}
function chooseFirmwareVersion(options, selectedVersion) {
  return options.find((option) => option.version === selectedVersion)?.version ?? options[0]?.version ?? null;
}
function manifestUrlFor(productId, version) {
  assertProductId(productId);
  assertVersion(version);
  const url = new URL(`manifests/manifest_${productId}-${version}.json`, ESP_WEB_INSTALLER_BASE_URL);
  if (url.origin !== "https://circuitsetup.github.io" || !url.pathname.startsWith("/ESPWebInstaller/manifests/")) {
    throw new Error("Invalid firmware manifest URL");
  }
  return url.href;
}
let loader;
const loadEspWebTools = () => loader ??= import("./circuitsetup-energy-meter-helper-install-button-QXOknnqv.js");
const installer = (option, manifestUrl) => b`
  <p class="firmware-summary">${option.productId} · ESPHome ${option.version}</p>
  <esp-web-install-button class="esp-web-installer" .manifest=${manifestUrl}>
    <button slot="activate" aria-label="Install firmware">Install firmware</button>
    <p slot="unsupported">Use Chromium with Web Serial to install firmware.</p>
    <p slot="not-allowed">Open this helper on HTTPS or localhost.</p>
  </esp-web-install-button>
`;
function espWebInstaller(option) {
  if (!option) return A;
  try {
    const manifestUrl = manifestUrlFor(option.productId, option.version);
    if (customElements.get("esp-web-install-button")) return installer(option, manifestUrl);
    return m(
      loadEspWebTools().then(
        () => installer(option, manifestUrl),
        () => b`<p role="alert">ESP Web Tools failed to load. Reload Home Assistant and retry.</p>`
      ),
      b`<p role="status">Loading installer…</p>`
    );
  } catch {
    return A;
  }
}
const warningCopy = {
  electrical_profile_requires_confirmation: "Electrical profile was inferred. Confirm it before applying changes.",
  legacy_generic_totals_unmanaged: "Existing generic totals stay unchanged unless you replace them.",
  stored_semantics_stale: "ESPHome source changed since the last helper save; the live source was read again.",
  config_contract_upgrade_required: "Configuration needs a helper contract update. Review it before applying."
};
function existingConfigurationStep(configuration, metadata, onManage, onCalibrateOnly, onBack) {
  if (!configuration.capabilities.configuration_authoritative || configuration.capabilities.semantic_source !== "legacy_inferred") return b``;
  const warnings = [.../* @__PURE__ */ new Set([...configuration.warnings, ...configuration.capabilities.reason_codes])];
  return b`<section class="existing-configuration" aria-label="Review Existing Setup">
    <p class="info-band"><strong>${warnings.includes("stored_semantics_stale") ? "Configuration changed externally" : "Ready for setup"}</strong></p>
    <p>This meter already has an ESPHome configuration. Review and manage it to save approved settings with Helper, or calibrate only and preserve its existing ownership.</p><details><summary>Configuration and inspection details</summary>
    <dl class="status-list">
      <div><dt>ESPHome configuration</dt><dd>${metadata.configurationFilename}</dd></div>
      <div><dt>Project</dt><dd>${metadata.projectName} · ${metadata.projectVersion}</dd></div>
      <div><dt>Detected hardware</dt><dd>${metadata.boardCount} ${metadata.boardCount === 1 ? "board" : "boards"} · ${metadata.ctCount} CT inputs</dd></div>
    </dl>
    <dl class="status-list">
      <div><dt>Read directly</dt><dd>Names, substitutions, current gains, line frequency, reporting interval, package state, and physical topology.</dd></div>
      <div><dt>Inferred or not recorded</dt><dd>Electrical profile, transformer and CT identity, used channels, circuit roles, and aggregate intent.</dd></div>
      <div><dt>Existing settings</dt><dd>Current gains, reporting multipliers, totals, and unowned YAML stay unchanged unless reviewed changes replace them.</dd></div>
    </dl>
    <dl class="status-list">
      <div><dt>What setup records</dt><dd>Reviewed meter profile, circuit settings, helper totals, and package options become helper-managed.</dd></div>
      <div><dt>What to confirm</dt><dd>Confirm settings the source cannot establish, such as CT identity and circuit purpose. Keep existing CT gains without choosing a replacement model.</dd></div>
    </dl>
    </details>
    ${warnings.length ? b`<div class="warning-band" role="note"><strong>Review notes</strong><ul>${warnings.map((warning) => b`<li>${warningCopy[warning] ?? "Some settings could not be identified from the source and need review."}</li>`)}</ul><details><summary>Technical details</summary><code>${warnings.join(", ")}</code></details></div>` : A}
    <div class="action-footer"><button class="secondary" @click=${onBack}>Back</button><button class="secondary" @click=${onCalibrateOnly}>Keep ESPHome configuration and calibrate only</button><button class="primary" @click=${onManage}>Review and manage with helper</button></div>
  </section>`;
}
function existingMeterInspection(candidates, inspection, busyAction, find, inspect, adopt, searched = false) {
  return b`<details class="existing-inspection"><summary>Meter not listed?</summary>
    <h3 id="find-existing-heading">Find another ESPHome meter</h3>
    <p>Checks one selected ESPHome entry before adoption. It does not install firmware.</p>
    <button class="secondary" data-action="find-existing" ?disabled=${Boolean(busyAction)} @click=${find}>
      ${busyAction === "find-existing" ? "Finding meters…" : "Find another ESPHome meter"}
    </button>
    ${searched && !candidates.length ? b`<p class="info-band" role="status">Could not find any more CircuitSetup energy meters</p>` : A}
    ${candidates.length ? b`<div class="meter-list">
      ${candidates.map((candidate) => b`<div class="meter-row">
        <span><strong>${candidate.title}</strong><small>${candidate.project_name ?? "Project label unavailable"}${candidate.project_version ? ` · ${candidate.project_version}` : ""}</small></span>
        <details><summary>Technical details</summary><p>${candidate.compatibility.join(", ")}</p></details>
        <button class="primary" data-action="inspect-existing" ?disabled=${Boolean(busyAction)} @click=${() => inspect(candidate.entry_id)}>
          ${busyAction === `inspect:${candidate.entry_id}` ? "Inspecting…" : "Inspect"}
        </button>
      </div>`)}
    </div>` : ""}
    ${inspection ? b`<div class="info-band" role="status">
      <strong>${inspection.device.title} passed inspection.</strong><p>Adopt this meter to calibrate it in Helper. Adoption does not install firmware or grant permission to replace its configuration.</p>
      <span>${inspection.topology.board_count} board${inspection.topology.board_count === 1 ? "" : "s"}; live meter-chip communication corroborated.</span>
      <button class="primary" data-action="adopt-inspected" ?disabled=${Boolean(busyAction)} @click=${() => adopt(inspection.device.entry_id)}>
        ${busyAction === `adopt:${inspection.device.entry_id}` ? "Adopting…" : "Adopt inspected meter"}
      </button>
    </div>` : ""}
  </details>`;
}
const boardLabel = (index) => index === 0 ? "Main Board" : `Add-on ${index}`;
const groupKeys = (board) => board === 0 ? ["main_1", "main_2"] : [`addon${board}_1`, `addon${board}_2`];
function offsetStep(data, actions) {
  const { topology: topology2, session: session2, board, stage, acknowledged, retryConfirmed, readiness, result, busy, stock = null } = data;
  const { selectBoard, selectStage, setAcknowledged, setRetryConfirmed, check, calibrate, reconnect, skip, back, continueOffset } = actions;
  const capability = session2?.offset_capability;
  const boards = session2?.offset_boards ?? [];
  const finalized = session2?.offset_disposition === "completed" || session2?.offset_disposition === "skipped" || session2?.offset_disposition === "partial" && session2.state === "applied_pending_restart_verification";
  const configuredTargets = session2?.configured_offset_targets ?? [];
  const stageTwoReady = boards.length > 0 && boards.every((item) => item.stages[0]?.state === "completed");
  const stageState = boards[board]?.stages[stage - 1]?.state ?? "not_started";
  const boardCount = topology2?.board_count ?? boards.length;
  const continueLabel = finalized ? "Continue to Voltage" : board + 1 < boardCount ? `Continue to Add-on ${board + 1}` : stage === 1 ? "Continue to Stage 2" : "Continue to Voltage";
  const canContinue = finalized || stageState === "completed";
  const preparation = stock?.preparation;
  const nativePreparation = Boolean(stock && (preparation?.mode ?? "native") === "native");
  const selectedInstances = groupKeys(board).map((id2) => id2.replace("main_", "meter_main"));
  const matching = preparation?.stage === stage && preparation.targets.length > 0 && preparation.targets.every((id2) => selectedInstances.includes(id2));
  const attempted = Boolean(matching && preparation?.attempted.length);
  const nativeReview = nativePreparation;
  const recovery = Boolean(result?.retry_allowed) || stageState === "partial" || stageState === "indeterminate" || attempted && stageState !== "completed";
  const actionReady = !stock || Boolean(matching && preparation?.action_ready && !attempted);
  const unavailable = capability?.status !== "available";
  const configuredOffsets = configuredTargets.some(([targetBoard, targetStage]) => targetBoard === board && targetStage === stage);
  const configuredStage = configuredOffsets && stageState === "completed" && !result;
  const keys = groupKeys(board);
  const tableByGroup = new Map(result?.expected_tables ?? []);
  const savedSources = new Map(readiness?.saved_offset_sources ?? []);
  return b`
    <section class="step-content offset-step" aria-labelledby="step-heading">
      ${configuredOffsets ? b`<p class="warning-band" data-offset-config-warning><strong>Existing offset values in the config file must be removed before re-running this calibration.</strong></p>` : A}
      ${unavailable ? b`
        <div class="warning-band" role="status">
          <strong>Offset calibration is ${capability?.status === "invalid" ? "not safely available" : "not available on this firmware"}.</strong>
          ${capability?.status === "invalid" ? b`<p>Repair reason: ${capability.repair_reason}</p>` : A}
          <p>Skip keeps offset values saved in flash. It does not clear them.</p>
        </div>
      ` : b`
        <ol class="offset-stage-stepper" aria-label="Offset calibration stages">
          <li class=${stage === 1 ? "active" : stageTwoReady ? "complete" : "pending"}>
            <button ?disabled=${busy} data-offset-stage="1" aria-current=${stage === 1 ? "step" : A} @click=${() => selectStage(1)}>1. Voltage/current zero offset</button>
          </li>
          <li class=${stage === 2 ? "active" : finalized ? "complete" : "pending"}>
            <button data-offset-stage="2" aria-current=${stage === 2 ? "step" : A} ?disabled=${busy || !stageTwoReady}
              @click=${() => selectStage(2)}>2. Active/reactive power offset</button>
          </li>
        </ol>
        <div class="board-tabs" role="tablist" aria-label="Offset calibration boards">
          ${Array.from({ length: topology2?.board_count ?? boards.length }, (_2, index) => b`
            <button ?disabled=${busy} role="tab" data-offset-board id=${`offset-board-tab-${index}`} aria-controls="offset-board-panel"
              aria-selected=${index === board} tabindex=${index === board ? "0" : "-1"}
              @keydown=${(event) => moveTab(event, index)} @click=${() => selectBoard(index)}>
              ${boardLabel(index)}
            </button>
          `)}
        </div>
        <div id="offset-board-panel" role="tabpanel" aria-labelledby=${`offset-board-tab-${board}`}>
          <h2>Optional offset calibration · Stage ${stage} · ${boardLabel(board)}</h2>
          <p>Offset calibration is optional and requires the power and wiring changes below. ${stock ? "Captured values stay pending until reviewed configuration is installed and selected." : "Offset values stay in meter flash."}</p>
          ${stock ? b`<section class="measurement-evidence" aria-label="Offset preparation backup">
            <h3>${nativeReview ? "Native offset readiness" : "Why preparation is required"}</h3>
            <p>${nativeReview ? "Uses the meter's native ATM90E32 offset controls; installs no firmware or zero-offset YAML." : "Temporarily installs zero offsets for selected chips so existing corrections do not affect measurements."}</p>
            <p>Saves both stages for selected chips in a private recovery backup. Uses fresh meter tables when available; a missing first-use table may use current Device Builder YAML. This is not flash readback; unknown values stay blocked.</p>
            ${matching && preparation?.installed ? b`<p>${preparation.action_ready ? "Preparation installed in this backend owner." : nativeReview ? "This historical preparation is not authorized by this backend owner. Review native offset readiness again; retained values are not lost." : "Preparation was installed, but this backend owner has not confirmed its receipt. Review the preparation for unfinished chips; retained values are not lost."}</p>` : A}
            <label class="check-row"><input type="checkbox" .checked=${stock.backupAcknowledged} @change=${(event) => stock.setBackup(event.target.checked)}> I understand that this step creates a private backup and ${nativeReview ? "uses the meter's native offset controls; no firmware is installed" : "installs a temporary zero-offset configuration"}.</label>
            <button class="secondary" data-action="prepare-offset" ?disabled=${busy || !stock.backupAcknowledged || stageState === "completed" || recovery && !retryConfirmed}
              @click=${stock.prepare}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Loading offset preparation…` : recovery ? nativeReview ? "Review unfinished-chip readiness" : "Review unfinished-chip preparation" : nativeReview ? "Review native offset readiness" : "Review offset preparation"}</button>
            ${attempted ? b`<p>${nativeReview ? "Run already attempted. Review unfinished-chip readiness before retrying; completed values, including zeros, stay retained." : "Historical preparation already attempted. Review it before retrying; completed values, including zeros, stay retained."}</p>` : A}
          </section>` : A}
          <div class="warning-band"><strong>Warning:</strong> An open-circuit CT on a live conductor can be hazardous. De-energize before unplugging any CT.</div>
          ${stage === 1 ? b`
            <p>De-energize all conductors. Unplug the voltage transformer/AC input and CT inputs. Power the meter from USB only. Check every voltage/current phase is near zero.</p>
          ` : b`
            <p>Power down before rewiring. Keep CT inputs unplugged and CTs off conductors. Connect, enclose, and energize only the voltage reference. Check voltage on both chips and near-zero current on every phase.</p>
          `}
          <p>Measurements cannot prove a transformer or CT is unplugged. Physical acknowledgement never replaces measured readiness.</p>
          <label class="check-row"><input type="checkbox" .checked=${acknowledged} @change=${(event) => setAcknowledged(event.target.checked)}>
            ${stage === 1 ? "I completed the USB-only, de-energized preparation." : "I powered down for rewiring and safely enclosed and energized only the voltage reference."}
          </label>
          <div class="offset-actions">
            <button class="secondary" data-action="check-offset" ?disabled=${busy || !acknowledged || stageState === "completed"} @click=${check}>
              ${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Checking measured readiness…` : "Check measured readiness"}
            </button>
            <button class="primary" data-action="calibrate-offset"
              ?disabled=${busy || configuredOffsets || !actionReady || !acknowledged || !readiness?.ready || stageState === "completed" || !stock && recovery && !retryConfirmed}
              @click=${calibrate}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Running Stage ${stage} calibration…` : result?.retry_allowed ? "Retry unfinished chip" : `Run Stage ${stage} calibration`}</button>
          </div>
          ${readiness ? b`
            <section class="measurement-evidence" aria-label="Offset readiness evidence">
              <h3>Measured readiness</h3>
              <div class=${readiness.ready ? "success-band" : "warning-band"} role="status" aria-live="polite">
                ${readiness.ready ? "Measured readiness passed." : "Measured readiness did not pass. Physical acknowledgement is not enough."}
              </div>
              ${readiness.reasons.length ? b`<ul>${readiness.reasons.map((reason) => b`<li>${reason}</li>`)}</ul>` : A}
              <dl class="threshold-grid">
                <div><dt>Samples per phase</dt><dd>${readiness.thresholds.sample_count}</dd></div>
                <div><dt>Zero voltage peak</dt><dd>${readiness.thresholds.zero_voltage_peak_volts} V</dd></div>
                <div><dt>Zero voltage spread</dt><dd>${readiness.thresholds.zero_voltage_spread_volts} V</dd></div>
                <div><dt>Zero current peak</dt><dd>${readiness.thresholds.zero_current_peak_amps} A</dd></div>
                <div><dt>Zero current spread</dt><dd>${readiness.thresholds.zero_current_spread_amps} A</dd></div>
                <div><dt>Voltage present minimum</dt><dd>${readiness.thresholds.voltage_present_minimum_volts} V</dd></div>
                <div><dt>Voltage present spread</dt><dd>${readiness.thresholds.voltage_present_spread_volts} V</dd></div>
              </dl>
              <table class="evidence-table"><thead><tr><th>Phase role</th><th>Quantity</th><th>Status</th><th>Mean</th><th>Peak</th><th>Spread</th></tr></thead><tbody>
                ${readiness.entities.map((entity) => b`<tr><td>${entity.role}</td><td>${entity.quantity}</td><td>${entity.ready ? "Ready" : entity.reasons.join("; ")}</td>
                  <td>${entity.window?.mean ?? "—"}</td><td>${entity.window?.absolute_peak ?? "—"}</td><td>${entity.window?.absolute_spread ?? "—"}</td></tr>`)}
              </tbody></table>
            </section>
          ` : A}
          <section class="measurement-evidence" aria-label="Per-chip offset progress" aria-live="polite">
            <h3>Per-chip progress</h3>
            <table><thead><tr><th>Chip</th><th>Previously saved offsets</th><th>This run</th><th>Backend evidence</th></tr></thead><tbody>
              ${keys.map((key) => b`<tr><td>${key}</td>
                <td>${tableByGroup.has(key) ? "Fresh calibration saved during this session." : configuredStage ? "Configured offset values recorded before this session." : !readiness ? "Check measured readiness to inspect saved offsets." : savedSources.get(key) === "flash" ? "Saved offsets detected; this run will recalibrate this chip." : savedSources.get(key) === "configuration" ? "Configuration offsets reported; this run will calibrate this chip." : "Saved-offset status unknown; this run still requires fresh calibration."}</td>
                <td>${tableByGroup.has(key) ? stock ? "Captured; pending configuration installation." : "Saved; restart verification required." : configuredStage ? "Already configured in YAML." : result?.unfinished_group_keys.includes(key) ? "Unfinished" : stageState.replaceAll("_", " ")}</td>
                <td>${tableByGroup.has(key) ? tableByGroup.get(key).map(([first, second]) => `${first}/${second}`).join(", ") : "—"}</td></tr>`)}
            </tbody></table>
          </section>
          ${recovery ? b`<aside class="recovery-panel" role="status" aria-live="assertive">
            <strong>${result ? result.state === "partial" ? "One chip finished; recovery is required" : "Calibration outcome is indeterminate" : "Recovery is required"}</strong>
            <p>${result?.error ?? "The prior operation did not finish cleanly"}. Reconnect and inspect before retrying only the unfinished chip.</p>
            <label class="check-row"><input type="checkbox" .checked=${retryConfirmed} @change=${(event) => setRetryConfirmed(event.target.checked)}> I reviewed the evidence and confirm this retry.</label>
            <button class="secondary" @click=${reconnect}>Reconnect and inspect</button>
          </aside>` : A}
        </div>
      `}
      <footer class="action-footer offset-footer">
        <button class="secondary" ?disabled=${busy} @click=${back}>Back</button>
        <button class="secondary" data-action="skip-offset" ?disabled=${busy || finalized} @click=${skip}>Skip offset calibration</button>
        <button class="primary" ?disabled=${busy || !canContinue} @click=${continueOffset}>${continueLabel}</button>
      </footer>
    </section>
  `;
}
function offsetPersistence(data, actions) {
  const { offsetFinalization: receipt, restartResult, hasPendingGains, busy, restartBusy } = data;
  const installed = Boolean(receipt?.installed && !receipt.cancelled && receipt.operation_id);
  const blocked = busy || restartBusy;
  return b`<section class="step-content" aria-labelledby="offset-final-heading">
    <h2 id="offset-final-heading">Keep captured offset calibration</h2>
    <p>Captured results stay in private backup. Both RMS and power tables are required for every affected chip before disabling native offset restore. Unknown evidence is not zero.</p>
    ${installed ? b`<p>Final configuration installed. Confirm fresh configuration selection; this confirms configured mode, not register readback. Retained values are not lost.</p>` : b`<p>Review and install captured offsets before confirming their configuration selection. Retained values, including zeros, stay in backup.</p>`}
    ${hasPendingGains ? b`<p class="info-band">Restart and verify pending gain calibration before continuing. This does not verify offsets.</p>` : A}
    <details><summary>Retained results and authority</summary>
      ${receipt?.results.length ? b`<table aria-label="Retained offset results"><thead><tr><th>Chip</th><th>Stage</th><th>ABC values</th><th>Actual prior register verification</th></tr></thead><tbody>${receipt.results.map(([id2, stage, table, verified]) => b`<tr><td>${id2}</td><td>${stage}</td><td>${table.map(([a2, b2]) => `${a2}/${b2}`).join(", ")}</td><td>${verified ? "Verified at capture" : "Not verified"}</td></tr>`)}</tbody></table>` : A}
      <p>${restartResult ? `Gain authority: ${restartResult.source_authority.replaceAll("_", " ")}.` : "No restart-verified gain evidence is available."} Selecting offset configuration never clears gain flash.</p>
    </details>
    <footer class="action-footer"><button class="secondary" ?disabled=${blocked} @click=${actions.backToOffsets}>Back to offset stages</button>
      ${hasPendingGains ? b`<button class="primary" ?disabled=${blocked} @click=${actions.restart}>${restartBusy ? "Restarting and verifying gains…" : "Restart and verify gains only"}</button>` : installed ? b`<button class="primary" ?disabled=${blocked} @click=${actions.reconcile}>Confirm installed offset configuration</button>` : b`<button class="primary" ?disabled=${blocked || !receipt?.results.length} @click=${actions.review}>Review captured offsets for installation</button>`}
    </footer>
  </section>`;
}
function restartStep(state, result, rollbackAvailable, busy, restart2, rollback, back) {
  const recovery = state.includes("failed") || state.includes("indeterminate");
  const hasOffsets = Boolean(result?.offset_groups?.length || result?.power_offset_groups?.length);
  const handoffStatus = result?.source_handoff_available ? result.config_filename : hasOffsets ? "Unavailable; offset calibration remains saved in flash" : "Unavailable in runtime-only mode";
  return b`
    <section class="step-content" aria-labelledby="step-heading">
      <p>Restart verification checks meter identity, topology, references, gains, offsets, and entity bindings.</p>
      <div class="status-band" role="status">${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Restarting and verifying…` : state || "Ready for restart verification"}</div>
      ${result ? b`<details><summary>Verification details</summary><dl class="status-list"><div><dt>Verification</dt><dd>${result.verification_id}</dd></div><div><dt>Authority</dt><dd>${result.source_authority.replaceAll("_", " ")}</dd></div><div><dt>Connection generation</dt><dd>${result.connection_generation}</dd></div><div><dt>Source handoff</dt><dd>${handoffStatus}</dd></div></dl></details>` : ""}
      ${state === "cancelled" ? b`<div class="recovery-panel"><strong>Session cancelled</strong><p>Cleanup completed; restart verification was not claimed.</p></div>` : ""}
      ${recovery ? b`<div class="recovery-panel"><strong>Recovery required</strong><p>Reconnect and inspect live session evidence before retrying. Use rollback only when available.</p>${rollbackAvailable ? b`<button class="danger" data-action="rollback" @click=${rollback}>Review rollback</button>` : ""}</div>` : ""}
      <footer class="action-footer"><button class="secondary" @click=${back} ?disabled=${busy}>Back</button><button class="primary" @click=${restart2} ?disabled=${busy || state === "cancelled" || Boolean(result)}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Restarting and verifying…` : state.includes("failed") ? "Retry restart verification" : "Restart and verify"}</button></footer>
    </section>
  `;
}
function preflightStatus(session2) {
  if (!session2) return b`<p>Starting a calibration session…</p>`;
  return session2.preflight.issues.length ? b`<div class="error-panel" role="alert" tabindex="-1"><strong>Calibration preflight failed</strong><ul>${session2.preflight.issues.map((issue) => b`<li>${issue.role}: ${issue.detail}</li>`)}</ul></div>` : b`<div class="success-band" role="status">Calibration controls and ranges passed preflight.</div>`;
}
function safetyStep(session2, acknowledged, setAcknowledged, confirm, cancel, back, busy = false) {
  return b`
    <section class="step-content" aria-labelledby="step-heading">
      ${preflightStatus(session2)}
      <section class="info-band" aria-label="Calibration roadmap"><strong>What you will do</strong><p>Confirm the safe setup, calibrate ${session2?.calibration_plan === "full" ? "offsets, voltage, and current" : "voltage and current"}, verify the restart, then review.</p></section>
      ${session2?.state === "cancelled" ? b`<div class="status-band" role="status">Calibration session cancelled. No restart verification was claimed.</div>` : ""}
      <ul class="safety-list">
        <li>Mains voltage is hazardous.</li>
        <li>Use a properly rated true-RMS reference instrument.</li>
        <li>Clamp the same conductor represented by the selected CT and keep the load stable.</li>
        <li>Do not work inside an energized panel unless qualified.</li>
        <li>The helper cannot electrically verify a burden-jumper change.</li>
      </ul>
      <p class="warning-band" role="note"><strong>Physical work required:</strong> Follow the wiring and de-energized steps on each calibration screen. The helper cannot verify panel changes.</p>
      <section class="warning-band" aria-labelledby="safety-heading">
        <h2 id="safety-heading">Safety acknowledgement</h2>
        <p>Confirm the setup is safe, isolated, and accessible.</p>
        <label class="check-row"><input type="checkbox" .checked=${acknowledged} @change=${(event) => setAcknowledged(event.target.checked)} /> I acknowledge and accept responsibility</label>
      </section>
      <button class="danger" @click=${cancel}>Cancel session</button>
      <footer class="action-footer">
        <button class="secondary" @click=${back}>Back</button>
        <button class="primary" @click=${confirm} ?disabled=${busy || session2?.state === "cancelled" || !acknowledged || Boolean(session2?.preflight.issues.length)}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Loading calibration…` : "Continue"}</button>
      </footer>
    </section>
  `;
}
const CONNECTIONS = [
  ["wifi", "Wi-Fi"],
  ["ethernet_lilygo", "LilyGO Ethernet"],
  ["ethernet_waveshare", "Waveshare Ethernet"]
];
const ADDON_PINS = ["(0, 16)", "(27, 17)", "(2, 21)", "(13, 22)", "(14, 25)", "(15, 26)"];
function setupDeviceStep(data, actions) {
  const { snapshot, addonCount, connection, busyAction = "", discoverOnly = false, firmwareCatalog = b``, importFailedDeviceId = null, existingCandidates = [], inspection = null, existingSearchComplete = false } = data;
  const { setAddon, setConnection, rescan, configure, adopt, findExisting = () => void 0, inspectExisting = () => void 0, adoptInspected = () => void 0 } = actions;
  return b`
    <section class="step-content setup-step" aria-labelledby="step-heading">
      ${snapshot?.devices.length ? b`<section aria-labelledby="existing-device-heading">
        <h2 id="existing-device-heading">Existing meters</h2>
        <p>Select a compatible meter connected to Home Assistant.</p>
        <div class="meter-list">
          ${snapshot.devices.map((device2) => b`
            <div class="meter-row">
              <div class="meter-details">
                <strong>${device2.title}</strong>
                <small>${device2.project_name} · ${device2.project_version ?? "version unavailable"}</small>
                <small class="meter-status">${device2.configuration ? "Managed in ESPHome Device Builder" : device2.importable ? "Import available" : "Calibration only — no editable source."}</small>
                ${!device2.configuration && !device2.importable ? b`<small>ESPHome source editing is unavailable. Calibration stays in meter flash and may be replaced by a later firmware install.</small>` : ""}
              </div>
              ${device2.importable && !device2.configuration ? b`<button class="primary" data-action="import-device" ?disabled=${Boolean(busyAction)}
                    @click=${() => adopt(device2.entry_id)}>${busyAction === `adopt:${device2.entry_id}` ? "Importing configuration…" : importFailedDeviceId === device2.entry_id ? "Retry import" : "Import configuration"}</button>` : b`<button class="primary" data-action="configure-device" ?disabled=${Boolean(busyAction)}
                    @click=${() => configure(device2.entry_id)}>${busyAction === `topology:${device2.entry_id}` ? "Loading meter…" : device2.configuration ? "Open setup" : "Open calibration"}</button>`}
            </div>
          `)}
        </div>
      </section>` : b``}
      ${existingMeterInspection(existingCandidates, inspection, busyAction, findExisting, inspectExisting, adoptInspected, existingSearchComplete)}
      ${discoverOnly ? "" : b`<details class="new-meter" ?open=${!snapshot?.devices.length}><summary>Set up a new meter</summary>
      <p class="info-band">Install and run ESPHome Device Builder in Home Assistant before setting up a new meter. <a href="https://esphome.io/install/" target="_blank" rel="noreferrer noopener">See how to install it in Home Assistant</a>.</p>
      <fieldset class="choice-field">
        <legend>Add-on boards</legend>
        <p>Select the number of attached add-on boards.</p>
        <div class="addon-options">
          ${Array.from({ length: 7 }, (_2, value) => b`
            <label class=${value === addonCount ? "selected" : ""}>
              <input name="addon-count" type="radio" .value=${String(value)}
                .checked=${value === addonCount} @change=${() => setAddon(value)} />
              <span>${value}</span>
            </label>
          `)}
        </div>
      </fieldset>
      <fieldset class="choice-field">
        <legend>Connection</legend>
        <p>Choose the network connection.</p>
        <div class="connection-options">
          ${CONNECTIONS.map(([value, label]) => b`
            <label class=${value === connection ? "selected" : ""}>
              <input name="connection-type" type="radio" .value=${value}
                .checked=${value === connection} @change=${() => setConnection(value)} />
              <span>${label}</span>
            </label>
          `)}
        </div>
      </fieldset>
      <section aria-labelledby="jumper-heading">
        <h2 id="jumper-heading">Add-on address jumper settings</h2>
        <dl class="summary-band">
          <div><dt>Add-on boards</dt><dd>${addonCount}</dd></div>
          <div><dt>Connection</dt><dd>${CONNECTIONS.find(([value]) => value === connection)?.[1]}</dd></div>
          ${ADDON_PINS.slice(0, addonCount).map((pins, index) => b`<div><dt>Add-on ${index + 1}</dt><dd>${pins}</dd></div>`)}
        </dl>
      </section>
      ${firmwareCatalog}
      <section class="next-steps" aria-labelledby="next-steps-heading">
        <h2 id="next-steps-heading">What happens next</h2>
        <ol>
          <li>After firmware installs, click <strong>Next</strong> in ESP Web Tools.</li>
          ${connection === "wifi" ? b`<li>In ESP Web Tools, enter your Wi-Fi credentials.</li>` : A}
          <li>Select <strong>Add to Home Assistant</strong> in ESP Web Tools, then finish adding the ESPHome integration in <strong>Home Assistant</strong>.</li>
          <li>Return to the Helper to discover the meter and import its configuration into ESPHome Device Builder. Use Rescan if it has not appeared.</li>
        </ol>
      </section>
      <p class="info-band">${connection === "wifi" ? "Use a USB data cable. ESP Web Tools sends Wi-Fi credentials directly to the meter; this helper does not store or send them to Home Assistant." : "Use a USB data cable, connect Ethernet and power, then wait for a DHCP address."}</p>
      </details>`}
      ${discoverOnly ? A : b`<button class="rescan" data-action="rescan" ?disabled=${Boolean(busyAction)} @click=${rescan}>${busyAction === "rescan" ? "Rescanning…" : "Rescan for device"}</button>`}
    </section>
  `;
}
function technicalDetails(topology2, session2, transaction2, stability2, calibration2, restart2 = null, completedWithoutChanges = false) {
  return b`
    <details>
      <summary>Technical details</summary>
      <div class="technical-grid">
        <section><h3>Configuration and project evidence</h3><ul>${topology2?.evidence.map((item) => b`<li>${item.source}: ${item.detail}</li>`) ?? "No evidence loaded."}</ul></section>
        ${session2 ? b`<section><h3>Semantic API mapping</h3><p>${session2.preflight.zeroed_roles.length} reference roles verified and zeroed.</p></section>` : ""}
        ${stability2.size ? b`<section><h3>Sample windows by target</h3>${[...stability2.entries()].map(([target, result]) => b`<div data-target=${target}>${stabilityEvidence(result)}</div>`)}</section>` : ""}
        ${calibration2.size ? b`<section><h3>Calibration results by target</h3>${[...calibration2.entries()].map(([target, result]) => b`<div data-target=${target}>${calibrationEvidence(result)}</div>`)}</section>` : ""}
        ${transaction2 ? b`<section><h3>Build evidence</h3><p>${transaction2.evidence.join(", ") || "No build issues recorded."}</p>
          ${transaction2.progress.length ? b`<p>${transaction2.progress.join(", ")}</p>` : ""}
          <p>Transaction ID: ${transaction2.transaction_id}; source hash: ${transaction2.source_sha256}.</p>
          ${transaction2.validation_detail ? b`<p>${transaction2.validation_detail.code === null ? "" : `Validation code ${transaction2.validation_detail.code}; `}${transaction2.validation_detail.error_record_count} error records; ${transaction2.validation_detail.warning_record_count} warning records.</p>` : ""}
          ${transaction2.upload_progress.length ? b`<ul>${transaction2.upload_progress.map((item) => b`<li>${item.stage}: ${item.percentage ?? "in progress"}${item.percentage != null ? "%" : ""}</li>`)}</ul>` : ""}
        </section>` : ""}
        ${restart2 || completedWithoutChanges ? b`<section><h3>Calibration completion record</h3><p>${restart2 ? `Restart-verified ${restart2.source_authority.replaceAll("_", " ")} calibration record` : "No-change completion; no restart-verified record was created"}</p><p>${restart2 ? `Verification ${restart2.verification_id}, source hash ${restart2.config_sha256 ?? "Unavailable"}, generation ${restart2.connection_generation}; ${restart2.offset_groups?.length ?? 0} voltage/current offset tables; ${restart2.power_offset_groups?.length ?? 0} power-offset tables.` : "The server confirmed there were no pending gain or offset changes."}</p></section>` : ""}
      </div>
    </details>
  `;
}
function summaryOutcome(input) {
  const offset = Boolean(input.restart?.offset_groups?.length || input.restart?.power_offset_groups?.length);
  const calibrationOnly = input.configurationMode === "legacy_editable" && input.legacyChoice === "calibrate_only";
  const migrated = input.legacyChoice === "manage_with_helper" && input.verifiedConfiguration;
  const warnings = input.unmanagedLegacyItems?.length ? [`Unmanaged legacy items: ${input.unmanagedLegacyItems.join(", ")}.`] : [];
  const heading = input.legacyChoice !== null ? "Review complete" : "Setup complete";
  if (input.offsetFinalization?.backup_available) return {
    heading,
    configurationStatus: input.offsetFinalization.installed ? "Offset configuration installed in ESPHome." : "Offset installation pending.",
    migrationStatus: migrated ? "Migration installed." : null,
    calibrationStatus: input.offsetFinalization.configuration_selected && input.offsetFinalization.action_ready ? "Offsets installed and configuration-selected; register readback not verified." : "Captured offsets retained; confirm final configuration selection.",
    authorityMessage: `Offsets: ${input.offsetFinalization.configuration_selected ? "configuration selected" : "pending configuration"}. Gains: ${input.restart?.source_authority.replaceAll("_", " ") ?? "unchanged"}. Selecting offsets does not clear gain flash.`,
    warnings
  };
  if (offset) return { heading, configurationStatus: calibrationOnly ? "ESPHome configuration was left untouched." : "Configuration authority is unchanged.", migrationStatus: migrated ? "Migration installed." : null, calibrationStatus: "Offsets remain in meter flash.", authorityMessage: "Offsets remain in meter flash.", warnings: [...warnings, "Offsets remain in meter flash."] };
  if (input.completedWithoutChanges) return { heading, configurationStatus: input.configurationInstalled ? "Configuration installed in ESPHome." : input.configurationMode === "runtime_only" ? "ESPHome source unchanged; no authoritative configuration was available." : calibrationOnly ? "ESPHome configuration was left untouched." : input.verifiedConfiguration ? "Helper-managed configuration was left unchanged." : "Configuration was left unchanged.", migrationStatus: migrated ? "Migration installed." : null, calibrationStatus: "Existing calibration was kept unchanged.", authorityMessage: "No restart-verified calibration record required.", warnings };
  if (input.configurationMode === "runtime_only") return { heading: "Setup complete", configurationStatus: "ESPHome source unchanged; no authoritative configuration was available.", migrationStatus: null, calibrationStatus: "Calibration is in meter flash; later firmware installs may replace it.", authorityMessage: "No authoritative ESPHome source is available.", warnings: [...warnings, "Calibration is in meter flash; later firmware installs may replace it."] };
  if (calibrationOnly && input.restart?.source_authority === "configuration") return { heading, configurationStatus: "Calibration gains changed in ESPHome; other configuration and external ownership were preserved.", migrationStatus: null, calibrationStatus: "Calibration gains saved; legacy configuration was not migrated.", authorityMessage: "Calibration gains are installed in ESPHome.", warnings };
  if (calibrationOnly) return { heading, configurationStatus: "ESPHome configuration was left untouched.", migrationStatus: null, calibrationStatus: "Calibration saved on the meter and checked after restart.", authorityMessage: "Calibration is in meter flash.", warnings: [...warnings, "Calibration is in meter flash; later firmware installs may replace it."] };
  if (input.restart?.source_authority === "configuration") return { heading, configurationStatus: "Configuration installed in ESPHome.", migrationStatus: migrated ? "Migration installed." : null, calibrationStatus: "Configuration and calibration installed in ESPHome.", authorityMessage: "Calibration is stored in ESPHome.", warnings };
  return { heading, configurationStatus: input.configurationInstalled ? "Configuration is installed on the meter." : "Meter configuration is unchanged.", migrationStatus: migrated ? "Migration installed." : null, calibrationStatus: "Calibration is in meter flash; later firmware installs may replace it.", authorityMessage: "Calibration is in meter flash.", warnings: [...warnings, "Calibration is in meter flash; later firmware installs may replace it."] };
}
function calibrationPersistence(data, actions) {
  return b`<section aria-label="Keep calibration"><p>${data.installed ? "Calibration is installed in ESPHome. Finish clearing the saved meter values." : "Choose where to keep verified calibration. A future firmware installation may replace calibration kept only on the meter."}</p><div class="confirmation-actions">${!data.installed ? b`<button class="secondary" data-action="keep-calibration-flash" ?disabled=${data.busy} @click=${actions.keep}>Keep calibration on meter</button>` : ""}<button class="primary" data-action="save-calibration" ?disabled=${data.busy} @click=${actions.save}>${data.installed ? "Retry clearing saved flash values" : "Save to ESPHome and install"}</button></div></section>`;
}
function summaryStep(data, actions) {
  const { topology: topology2, session: session2, transaction: transaction2, stability: stability2, calibration: calibration2, restart: restart2, completedWithoutChanges, projectVersion, meterConfiguration: meterConfiguration2 = null, impact = null, configurationMode = "helper_managed", legacyChoice = null, configurationInstalled = false, handoffDeclined = false, sourceConfiguration = null, offsetFinalization: offsetFinalization2 = null, newCycleAcknowledged = false, busy = false } = data;
  const { saveCalibration, back, finish = () => void 0, keepCalibrationInFlash = () => void 0, setNewCycleAcknowledged = () => void 0, newCycle = () => void 0 } = actions;
  const hasOffsets = Boolean(restart2?.offset_groups?.length || restart2?.power_offset_groups?.length);
  const handoffAction = !offsetFinalization2?.backup_available && !handoffDeclined && restart2?.source_authority === "saved_flash" && restart2.config_filename && !hasOffsets && (restart2.source_handoff_available || restart2.source_handoff_firmware_installed);
  const offsetComplete = offsetFinalization2?.configuration_selected && offsetFinalization2.action_ready && session2?.has_pending_calibration === false;
  const totalsEvidence = meterConfiguration2 ?? (configurationMode !== "runtime_only" && sourceConfiguration?.capabilities.configuration_authoritative ? sourceConfiguration : null);
  const totalsImpact = meterConfiguration2 ? impact : totalsEvidence?.configuration_impact ?? null;
  const aggregate = (id2) => totalsEvidence?.configuration.aggregates.find((item) => item.aggregate_id === id2) ?? totalsEvidence?.totals.automatic_candidates.find((item) => item.aggregate_id === id2);
  const totalName = (id2) => aggregate(id2)?.name ?? id2;
  const displayedTotals = totalsEvidence?.total_details.map((total) => {
    const source = total.kind === "native_total" ? { kind: "native_total", source_id: total.total_id } : { kind: "aggregate", aggregate_id: total.total_id };
    const { totals, configuration } = totalsEvidence;
    const leaves = sourceLeaves([source], totals, configuration.aggregates).sort((a2, b2) => a2 - b2);
    const definition = aggregate(total.total_id);
    const sources = total.kind === "native_total" ? total.native_sources.length ? total.native_sources.map((source_id) => ({ kind: "native_total", source_id })) : leaves.map((channel) => ({ kind: "channel", channel })) : definition.sources;
    let formula = sourceFormula(sources, totals, configuration.aggregates);
    if (total.kind === "aggregate" && definition?.measurement_method === "one_ct_double_power") formula = `2 × (${formula}) Watts; measured Amps`;
    if (total.kind === "aggregate" && definition?.measurement_method === "both_conductors_one_ct") formula += " (both conductors)";
    const parents = configuration.aggregates.filter((parent) => parent.sources.some((item) => source.kind === "native_total" ? item.kind === "native_total" && item.source_id === source.source_id : item.kind === "aggregate" && item.aggregate_id === source.aggregate_id)).map((parent) => parent.name);
    return { ...total, name: sourceFormula([source], totals, configuration.aggregates), formula, leaf_channels: leaves, parents };
  }) ?? [];
  const unmanagedLegacyItems = totalsEvidence?.warnings.filter((warning) => warning.includes("unmanaged"));
  const outcome = summaryOutcome({
    configurationMode,
    legacyChoice,
    completedWithoutChanges,
    configurationInstalled,
    restart: restart2,
    offsetFinalization: offsetFinalization2,
    verifiedConfiguration: meterConfiguration2 !== null,
    ...unmanagedLegacyItems ? { unmanagedLegacyItems } : {}
  });
  const boards = (values) => values.flatMap((enabled, board) => enabled ? [board === 0 ? "Main Board" : `Add-on ${board}`] : []);
  return b`<section class="step-content" aria-labelledby="step-heading">
    <div class=${offsetComplete || restart2 || completedWithoutChanges ? "success-band" : "recovery-panel"} role="status">${offsetFinalization2?.backup_available || restart2 || completedWithoutChanges ? outcome.calibrationStatus : b`<strong>Restart verification is not complete</strong><p>Summary stays unverified until authoritative restart evidence returns.</p>`}</div>
    ${offsetFinalization2?.backup_available ? b`<section aria-label="Retained offset calibration"><h2>Offset configuration and retained backup</h2>
      <table><thead><tr><th>Chip</th><th>Stage</th><th>ABC values</th><th>Actual prior register verification</th></tr></thead><tbody>${offsetFinalization2.results.map(([id2, stage, table, verified]) => b`<tr><td>${id2}</td><td>${stage}</td><td>${table.map(([a2, b2]) => `${a2}/${b2}`).join(", ")}</td><td>${verified ? "Verified at capture" : "Not verified"}</td></tr>`)}</tbody></table>
      <p>Keeps the active operation and one prior finalized operation. Older archives rotate only when you start a new cycle; opening or reloading never rotates them.</p>
      <label class="check-row"><input type="checkbox" .checked=${newCycleAcknowledged} @change=${(event) => setNewCycleAcknowledged(event.target.checked)}> I acknowledge a new offset cycle and backup retention.</label>
      <button class="secondary" ?disabled=${busy || !newCycleAcknowledged || !offsetComplete} @click=${newCycle}>Start new offset cycle</button>
    </section>` : ""}
    <p>${outcome.configurationStatus}</p>
    <details><summary>Configuration and meter details</summary><dl class="summary-list"><div><dt>Meter topology</dt><dd>${topology2?.ct_count ?? "—"} CTs in ${topology2?.group_count ?? "—"} groups</dd></div><div><dt>Project version</dt><dd>${projectVersion ?? "Unavailable"}</dd></div><div><dt>Configuration status</dt><dd>${outcome.configurationStatus}</dd></div>${outcome.migrationStatus ? b`<div><dt>Migration</dt><dd>${outcome.migrationStatus}</dd></div>` : ""}<div><dt>Calibration outcome</dt><dd>${outcome.calibrationStatus}</dd></div><div><dt>Calibration authority</dt><dd>${outcome.authorityMessage}</dd></div>${meterConfiguration2 ? b`<div><dt>Installed electrical profile</dt><dd>${meterConfiguration2.configuration.meter.electrical_system.replaceAll("_", " ")} · ${meterConfiguration2.configuration.meter.line_frequency_hz} Hz</dd></div><div><dt>Voltage references</dt><dd>${meterConfiguration2.configuration.meter.voltage_references.length}</dd></div><div><dt>Used channels</dt><dd>${meterConfiguration2.configuration.channels.filter((channel) => channel.enabled).length}</dd></div><div><dt>Installed package scope</dt><dd>PQ: ${boards(meterConfiguration2.configuration.power_quality).join(", ") || "none"} · reactive power, apparent power, and power factor for used CTs; status: ${boards(meterConfiguration2.configuration.status_fields).join(", ") || "none"} · native API diagnostics disabled by default in Home Assistant</dd></div><div><dt>Reporting and measurements</dt><dd>${meterConfiguration2.configuration.meter.update_interval_s} seconds${impact ? `; ${impact.numeric_entity_count + impact.text_entity_count} Helper-managed measurements, ~${impact.approximate_publications_per_second.toFixed(1)} publications/sec` : ""}</dd></div>` : ""}</dl>
    ${totalsEvidence ? b`<section aria-labelledby="summary-totals-heading"><h2 id="summary-totals-heading">${!meterConfiguration2 || totalsEvidence.capabilities.reason_codes.includes("totals_adoption_required") ? "Legacy read-only totals" : "Helper-managed totals"}</h2>
      ${!meterConfiguration2 ? b`<p>Source snapshot: totals were not adopted or verified as installed by this workflow.</p>` : ""}
      ${totalsImpact ? b`<p>${totalsImpact.public_total_entity_count} public total entities; ${totalsImpact.internal_total_sensor_count} internal total sensors; ${totalsImpact.energy_entity_count} public energy entities.</p>` : b`<p>Current total counts are unavailable.</p>`}
      ${!totalsEvidence.totals.migration.native_visibility_resolved ? b`<p>Counts are confirmed but incomplete: native visibility is unresolved.</p>` : ""}
      <p>Public outputs go to Home Assistant. Internal dependencies stay in firmware for other totals or energy integration.</p>
      ${displayedTotals.map((total) => b`<article class="total-summary" aria-label=${total.name}>
        <h3>${total.name}</h3>
        <p>${total.ownership === "helper_managed" ? "Helper-managed" : "Read-only source YAML"}</p>
        <p>Public outputs: ${total.public_outputs.join(", ") || "none"}</p>
        ${total.internal_outputs.length ? b`<p>Internal outputs: ${total.internal_outputs.join(", ")}</p>` : ""}
        ${total.unverified_outputs.length ? b`<p>Unverified outputs: ${total.unverified_outputs.join(", ")}</p>` : ""}
        <p>Formula: ${total.formula}</p><p>Coverage: ${total.leaf_channels.map((channel) => `CT${channel}`).join(", ")}</p>
        ${total.parents.length ? b`<p>Feeds into: ${total.parents.join(", ")}</p>` : ""}
      </article>`)}
      <h3>Totals migration</h3>
      ${totalsEvidence.totals.migration.legacy_parent_links.length ? b`<ul>${totalsEvidence.totals.migration.legacy_parent_links.map((link) => b`<li>${totalName(link.child_id)} → ${totalName(link.proposed_parent_id)}: pending review</li>`)}</ul>` : b`<p>No pending legacy relationships.</p>`}
      ${totalsEvidence.totals.migration.native_visibility_confirmation_required ? b`<p>Native visibility confirmation is pending a verified save.</p>` : ""}
      ${legacyTotalsNotice(totalsEvidence.capabilities)}</section>` : ""}
    </details>
    ${outcome.warnings.filter((warning) => !(handoffAction && warning.includes("later firmware")) && warning !== outcome.calibrationStatus).map((warning) => b`<p class="warning-band" role="status">${warning}</p>`)}
    ${technicalDetails(topology2, session2, transaction2, stability2, calibration2, restart2, completedWithoutChanges)}
    <footer class="action-footer"><button class="secondary" ?disabled=${busy} @click=${back}>Back</button>${handoffAction ? calibrationPersistence({ installed: restart2?.source_handoff_firmware_installed, busy }, { keep: keepCalibrationInFlash, save: saveCalibration }) : b`<button class="primary" data-action="finish" ?disabled=${busy} @click=${finish}>Finish</button>`}</footer>
  </section>`;
}
function topologyMismatch(topology2) {
  const expected = topology2.addon_count;
  const sources = topology2.evidence.map((item) => item.source);
  return expected < 0 || expected > 6 || topology2.board_count !== expected + 1 || topology2.ct_count !== 6 * (expected + 1) || topology2.group_count !== 2 * (expected + 1) || topology2.evidence.length < 1 || topology2.evidence.length > 5 || new Set(sources).size !== sources.length || !sources.some((source) => ["config_project", "config_packages", "native_project"].includes(source)) || topology2.evidence.some((item) => item.addon_count !== expected);
}
function topologyStep(topology2, projectVersion, back, continueFlow, forceMismatch = false, busy = false, calibrationPreparation2 = null, prepareCalibration = () => void 0) {
  const mismatch = forceMismatch || topologyMismatch(topology2);
  return b`
    <section class="step-content" aria-labelledby="step-heading">
      <p class="info-band">Detected ${topology2.board_count} boards and ${topology2.ct_count} CTs on ${topology2.connection_type}. ${mismatch ? "Hardware evidence conflicts." : "Hardware evidence agrees."}</p>
      <details>
        <summary>Technical details</summary>
        <dl>
          <div><dt>Project</dt><dd>${topology2.project_name}</dd></div>
          <div><dt>Version</dt><dd>${projectVersion ?? "unavailable"}</dd></div>
          <div><dt>Measurement groups</dt><dd>${topology2.group_count}</dd></div>
        </dl>
        <table class="evidence-table">
          <thead><tr><th>Source</th><th>Add-ons</th><th>Evidence</th></tr></thead>
          <tbody>${topology2.evidence.map((item) => b`
            <tr><td>${item.source.replaceAll("_", " ")}</td><td>${item.addon_count}</td><td>${item.detail}</td></tr>
          `)}</tbody>
        </table>
      </details>
      ${mismatch ? b`
        <div class="error-panel" role="alert" tabindex="-1">
          <strong>Topology mismatch</strong>
          <span>Configuration and runtime evidence disagree. Resolve it before continuing.</span>
        </div>
      ` : b`<div class="success-band" role="status">Topology evidence agrees.</div>`}
      ${!mismatch && calibrationPreparation2?.state === "available_to_prepare" ? b`
        <div class="info-band" role="status">
          <strong>Firmware lacks calibration controls.</strong>
          <span>Review the official calibration package and literal enable flags before installing.</span>
          <button class="secondary" data-action="prepare-calibration" ?disabled=${busy} @click=${prepareCalibration}>
            ${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Preparing calibration controls…` : "Prepare reviewed official calibration controls"}
          </button>
        </div>
      ` : !mismatch && calibrationPreparation2?.state === "cannot_safely_manage" ? b`
        <div class="warning-band" role="status">
          Calibration preparation is unavailable: ${calibrationPreparation2.reason_code.replaceAll("_", " ")}.
        </div>
      ` : ""}
      <footer class="action-footer">
        <button class="secondary" @click=${back}>Back</button>
        ${mismatch ? "" : b`<button class="primary" data-action="continue" ?disabled=${busy} @click=${continueFlow}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Loading CTs…` : "Continue"}</button>`}
      </footer>
    </section>
  `;
}
function voltageStep(topology2, session2, board, references, referenceLabels = [], stability2, results, busy, selectBoard, setReference, check, calibrate, reconnect, cancel, calibrationAvailable = true, visual) {
  const count = references.length;
  const referenceReady = references.some((value) => value > 0) && references.every((value) => value === 0 || Number.isFinite(value) && value >= 1 && value <= 600);
  const sourceIds = board === 0 ? ["meter_main1", "meter_main2"] : [`addon${board}_1`, `addon${board}_2`];
  const completedInstanceIds = new Set(results.flatMap((result) => result.state === "applied_pending_restart_verification" && result.gain_evidence?.flash_saved ? [result.gain_evidence.instance_id] : []));
  const complete = completedInstanceIds.size === sourceIds.length && sourceIds.every((instance) => completedInstanceIds.has(instance));
  const retry = results.find((result) => result.retry_allowed) ?? null;
  const terminal = results.some((result) => result.state !== "applied_pending_restart_verification" && !result.retry_allowed);
  const recovery = session2?.gain_recovery?.target === "voltage" ? session2.gain_recovery : null;
  const boardLabel2 = board === 0 ? "Main Board" : `Add-on ${board}`;
  return b`
    <section class="step-content calibration-step" aria-labelledby="step-heading">
      ${calibrationProgress(referenceReady, stability2, complete ? results[0] ?? null : null, session2?.calibration_plan ?? "full")}
      <div class="board-tabs" role="tablist" aria-label="Voltage calibration boards">
        ${Array.from({ length: topology2?.board_count ?? 1 }, (_2, index) => b`<button ?disabled=${busy || recovery} role="tab" data-voltage-board
          id=${`voltage-board-tab-${index}`} aria-controls="voltage-board-panel"
          aria-selected=${index === board} tabindex=${index === board ? "0" : "-1"}
          @keydown=${(event) => moveTab(event, index)}
          @click=${() => selectBoard(index)}>${index === 0 ? "Main Board" : `Add-on ${index}`}</button>`)}
      </div>
      <div id="voltage-board-panel" role="tabpanel" aria-labelledby=${`voltage-board-tab-${board}`}>
      <h2>Calibrate Voltage</h2>
      <p>Enter a trusted reference for each voltage to calibrate. Leave other references blank to keep their existing gains.</p>
      ${visualCalibration(visual)}
      ${calibrationSourceEvidence(session2, sourceIds, "Voltage", completedInstanceIds)}
      <div class="reference-block">
        ${Array.from({ length: count }, (_2, index) => b`<label>${referenceLabels[index] ?? (count === 1 ? "Trusted instrument" : `Voltage ${index + 1}`)} trusted reference
          <span>V</span><input aria-label=${`${referenceLabels[index] ?? "Voltage"} reference (V)`} type="number" min="0.01" step="0.01" .value=${references[index] ? String(references[index]) : ""}
            @input=${(event) => setReference(index, Number(event.target.value))} /></label>`)}
      </div>
      <div class="calibration-actions"><button class="secondary" @click=${check} ?disabled=${busy || !referenceReady || !calibrationAvailable}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Loading live voltage data…` : "Check stability"}</button>
        <button class="primary" @click=${calibrate} ?disabled=${busy || !referenceReady || !calibrationAvailable || !stability2?.stable || terminal || complete && !retry}>${busy ? b`<span class="loading-spinner" aria-hidden="true"></span>Calibrating voltage…` : retry ? "Retry voltage calibration" : "Calibrate voltage"}</button></div>
      ${stability2 ? b`<div class=${stability2.stable ? "success-band" : "warning-band"} role="status">${stability2.stable ? "Stable and ready for calibration." : stability2.windows.length ? "Data is changing too much; keep the load and reference steady." : "Waiting for live data…"}</div>` : ""}
      ${stabilityEvidence(stability2)}
      ${complete ? b`<div class="success-band" role="status">Voltage calibration complete for ${boardLabel2}.</div>` : ""}
      ${results.map((result) => calibrationEvidence(result))}
      ${recovery || results.some((result) => result.state === "indeterminate") ? b`<aside class="recovery-panel" role="status"><strong>${(recovery?.results ?? results).some((result) => result.state === "indeterminate") ? "Calibration outcome indeterminate" : "Calibration outside tolerance"}</strong><p>${retry && !terminal ? "Enter the affected reference and check stability before retrying." : "No automatic retry will be made."}</p><button class="secondary" ?disabled=${busy} @click=${reconnect}>Reconnect and inspect</button><button class="danger" ?disabled=${busy} @click=${cancel}>Cancel session</button></aside>` : ""}
      </div>
    </section>
  `;
}
const LABELS = {
  device: "Choose meter",
  meter: "Configure meter",
  "install-configuration": "Review and install",
  calibration: "Calibrate — optional",
  complete: "Done"
};
function workflowProgress(phases, mobileOpen, toggle, navigateToSetup, busy) {
  const current = phases.find((phase) => phase.status === "current");
  return b`
    <aside class=${mobileOpen ? "workflow mobile-open" : "workflow"}>
      <div class="brand">CircuitSetup</div>
      <nav aria-label="Setup progress">
        <ol>${phases.map((phase) => b`
          <li class=${phase.status}>
            ${phase.id === "device" && phase.status === "completed" ? b`<button class="step-button" ?disabled=${busy} @click=${navigateToSetup}>
                  <span class="number">${phase.index + 1}</span><span>Choose another meter</span>
                </button>` : b`<div class="step-button" aria-current=${phase.status === "current" ? "step" : A}>
                  <span class="number">${phase.index + 1}</span><span>${LABELS[phase.id]}${phase.status === "skipped" ? " · Not needed" : ""}</span>
                </div>`}
          </li>
        `)}</ol>
      </nav>
    </aside>
    <div class="mobile-progress">
      <span>${current ? `Phase ${current.index + 1} of ${phases.length} — ${LABELS[current.id]}` : "Workflow complete"}</span>
      <button aria-label="Show setup steps" aria-expanded=${mobileOpen} @click=${toggle}>Steps</button>
    </div>
  `;
}
const panelStyles = i$5`
  :host {
    --accent: var(--primary-color, #00639b);
    --on-accent: var(--text-primary-color, #fff);
    --surface: var(--ha-card-background, var(--card-background-color, #fff));
    --surface-alt: var(--secondary-background-color, #f1f3f4);
    --text: var(--primary-text-color, #212121);
    --muted: var(--secondary-text-color, #727272);
    --border: var(--divider-color, #e0e0e0);
    --success: var(--success-color, #0f7b55);
    --danger: var(--error-color, #b3261e);
    --focus: var(--primary-color, #00639b);
    --radius: var(--ha-card-border-radius, var(--ha-border-radius-lg, 12px));
    --radius-small: var(--ha-border-radius-md, 8px);
    display: block;
    min-height: 100vh;
    color: var(--text);
    background: var(--primary-background-color, #fafafa);
    font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif);
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-normal, 400);
    line-height: var(--ha-line-height-normal, 1.6);
    -webkit-font-smoothing: var(--ha-font-smoothing, antialiased);
    -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing, grayscale);
    overflow-x: hidden;
  }
  * { box-sizing: border-box; }
  button, input, select { font: inherit; color: inherit; }
  button, input, select, summary { min-height: 44px; }
  button { border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius-small); padding: 0.65rem 1rem; cursor: pointer; font-weight: var(--ha-font-weight-action, 500); }
  button:hover:not(:disabled) { border-color: var(--accent); background: var(--surface-alt); }
  button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  button:disabled { opacity: .45; cursor: not-allowed; }
  .loading-spinner { display: inline-block; width: .85em; height: .85em; margin-inline-end: .45em; border: 2px solid currentColor; border-inline-end-color: transparent; border-radius: 50%; vertical-align: -.12em; animation: loading-spinner 0.7s linear infinite; }
  @keyframes loading-spinner { to { transform: rotate(360deg); } }
  input:not([type="radio"]):not([type="checkbox"]), select { background: var(--surface); border-color: var(--border); border-radius: var(--radius-small); }
  input[type="radio"], input[type="checkbox"] { accent-color: var(--accent); }
  .primary, .rescan { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
  .primary:hover:not(:disabled), .rescan:hover:not(:disabled) { background: var(--accent); }
  .secondary { color: var(--accent); background: var(--surface); border-color: var(--accent); }
  .danger { color: var(--danger); border-color: var(--danger); background: var(--surface); }
  .app { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; }
  aside.workflow { background: var(--surface); color: var(--text); padding: 24px 16px; border-right: 1px solid var(--border); }
  .brand { color: var(--text); font-size: var(--ha-font-size-xl, 20px); font-weight: var(--ha-font-weight-medium, 500); margin: 0 8px 28px; }
  aside.workflow nav ol { list-style: none; margin: 0; padding: 0; }
  aside.workflow nav li { position: relative; min-height: 60px; }
  aside.workflow nav li:not(:last-child)::after { content: ""; position: absolute; left: 25px; top: 42px; width: 1px; height: 20px; background: var(--border); }
  .step-button { display: grid; grid-template-columns: 36px 1fr; gap: 10px; align-items: center; width: 100%; padding: 4px 8px; border: 0; background: transparent; color: inherit; text-align: left; font-weight: var(--ha-font-weight-medium, 500); }
  .step-button .number { display: grid; place-items: center; width: 36px; height: 36px; border: 1px solid var(--border); border-radius: 50%; }
  li.current .step-button { color: var(--accent); background: var(--surface-alt); font-weight: var(--ha-font-weight-bold, 700); }
  li.current .number { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
  li.completed .step-button { color: var(--muted); }
  main { min-width: 0; padding: 32px 40px 88px; }
  .mobile-progress { display: none; }
  .product-title { font-size: var(--ha-font-size-3xl, 28px); line-height: var(--ha-line-height-condensed, 1.2); font-weight: var(--ha-font-weight-normal, 400); margin: 0 0 24px; }
  h1 { margin: 0 0 20px; font-size: var(--ha-font-size-2xl, 24px); line-height: var(--ha-line-height-condensed, 1.2); font-weight: var(--ha-font-weight-normal, 400); }
  h2 { margin: 24px 0 8px; font-size: var(--ha-font-size-xl, 20px); font-weight: var(--ha-font-weight-medium, 500); }
  h3 { font-size: var(--ha-font-size-l, 16px); font-weight: var(--ha-font-weight-medium, 500); }
  p { color: var(--muted); font-size: var(--ha-font-size-s, 13px); line-height: var(--ha-line-height-condensed, 1.3); }
  .step-content { max-width: 1320px; }
  fieldset { border: 0; margin: 0 0 26px; padding: 0; }
  legend { font-size: var(--ha-font-size-xl, 20px); font-weight: var(--ha-font-weight-medium, 500); }
  .name-mode { display: grid; gap: 8px; }
  .name-mode label { display: flex; align-items: center; gap: 8px; }
  .name-mode input { margin: 0; }
  .choice-field > p { margin: 3px 0 12px; }
  .addon-options { display: grid; grid-template-columns: repeat(7, minmax(52px, 1fr)); gap: 12px; max-width: 760px; }
  .addon-options label, .connection-options label { display: flex; align-items: center; border: 1px solid var(--border); border-radius: var(--radius-small); background: var(--surface); cursor: pointer; }
  .addon-options label:focus-within, .connection-options label:focus-within, .meter-row:focus-within { outline: 2px solid var(--focus); outline-offset: 2px; }
  .addon-options label { justify-content: center; min-height: 56px; font-size: var(--ha-font-size-l, 16px); font-weight: var(--ha-font-weight-medium, 500); }
  .addon-options input, .connection-options input, .meter-row input { position: absolute; opacity: 0; pointer-events: none; }
  .addon-options .selected { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
  .connection-options { display: grid; gap: 10px; max-width: 760px; }
  .connection-options label { min-height: 58px; padding: 0 20px; font-size: var(--ha-font-size-l, 16px); font-weight: var(--ha-font-weight-medium, 500); }
  .connection-options label::before { content: ""; width: 22px; height: 22px; margin-right: 22px; border: 2px solid var(--border); border-radius: 50%; }
  .connection-options .selected { border-color: var(--accent); }
  .connection-options .selected::before { border: 6px solid var(--accent); }
  .summary-band, .info-band, .success-band, .warning-band, .status-band { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; font-size: var(--ha-font-size-s, 13px); line-height: var(--ha-line-height-condensed, 1.3); }
  .info-band button, .success-band button, .warning-band button, .status-band button,
  .info-band label, .success-band label, .warning-band label, .status-band label { font-size: var(--ha-font-size-m, 14px); line-height: var(--ha-line-height-normal, 1.6); }
  .graph-status { min-height: calc(3.2em + 30px); }
  dl { margin: 0; }
  dl div { display: flex; gap: 12px; }
  dt { font-weight: var(--ha-font-weight-bold, 700); }
  dd { margin: 0; }
  .existing-configuration .status-list > div { display: grid; grid-template-columns: minmax(190px, 240px) minmax(0, 1fr); gap: 12px; }
  .summary-band strong, .success-band { color: var(--success); }
  .esp-web-installer {
    --esp-tools-button-color: var(--accent);
    --esp-tools-button-text-color: var(--on-accent);
    --esp-tools-button-border-radius: var(--radius-small);
  }
  .esp-web-installer [slot="activate"] { min-height: 44px; color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
  .esp-web-installer [slot="activate"]:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .error-panel, .recovery-panel { display: grid; gap: 6px; margin-top: 16px; padding: 16px; border: 1px solid var(--danger); border-radius: var(--radius); color: var(--danger); background: var(--surface); }
  .error-panel span, .error-panel li, .recovery-panel p { color: var(--text); }
  .meter-list { display: grid; gap: 10px; }
  .meter-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 16px 24px; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .meter-row.selected { border-color: var(--accent); background: var(--surface-alt); }
  .meter-details { min-width: 0; overflow-wrap: anywhere; }
  .meter-details strong { display: block; font-size: var(--ha-font-size-l, 16px); }
  .meter-row small { display: block; color: var(--muted); }
  .meter-status { margin-top: 6px; }
  .meter-row > button { justify-self: start; }
  .identity-strip { display: flex; flex-wrap: wrap; gap: 16px 28px; padding: 14px 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 12px; border-bottom: 1px solid var(--border); text-align: left; }
  .board-tabs, .target-tabs { display: flex; gap: 18px; overflow-x: auto; border-bottom: 1px solid var(--border); }
  .board-tabs button, .target-tabs button { flex: 0 0 auto; border: 0; border-radius: 0; background: transparent; }
  .board-tabs button[aria-selected="true"], .target-tabs button[aria-pressed="true"] { color: var(--accent); border-bottom: 2px solid var(--accent); }
  .ct-table { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); overflow-x: auto; overflow-y: hidden; }
  .ct-header, .ct-row { display: grid; grid-template-columns: .45fr .45fr 1.35fr 1fr 1.45fr 1fr; align-items: start; gap: 10px; padding: 8px 10px; }
  .ct-header { font-weight: var(--ha-font-weight-bold, 700); background: var(--surface-alt); }
  .ct-names-only .ct-header, .ct-name-row { grid-template-columns: .45fr 1fr; }
  .ct-unused-row { grid-template-columns: .45fr .45fr 4.8fr; min-height: 0; }
  .ct-model-field, .ct-model-field > label { display: grid; gap: 4px; min-width: 0; }
  .required-voltage-fields { display: grid; gap: 12px; }
  .ct-row { min-height: 60px; border-top: 1px solid var(--border); }
  .ct-index { font-weight: var(--ha-font-weight-bold, 700); }
  .ct-row > label { display: grid; align-content: start; gap: 4px; }
  .ct-row > label.check-row { display: flex; }
  .ct-row input, .ct-row select { width: 100%; min-width: 0; padding: 6px 8px; border: 1px solid var(--border); border-radius: var(--radius-small); }
  .ct-row input[type="checkbox"] { width: auto; }
  .preserve-gain { margin: 6px 10px; }
  .preserve-gain small { display: block; color: var(--muted); }
  .technical-details { margin: 0; border: 0; border-radius: 0; }
  .mobile-label { display: none; }
  .ct-detail { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px 32px; padding: 12px 20px; background: var(--surface-alt); border-top: 0; }
  .ct-detail .ct-reporting-multiplier { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: start; gap: 6px 12px; }
  .ct-reporting-multiplier dd { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .ct-reporting-multiplier dd select { width: auto; min-width: 6rem; }
  .aggregate-list { display: grid; gap: 16px; margin: 14px 0; }
  .default-totals { display: grid; gap: 12px; margin: 24px 0; }
  .default-totals h2, .default-totals p { margin: 0; }
  .automatic-totals { display: grid; gap: 12px; margin: 24px 0; }
  .automatic-totals h2, .automatic-totals p { margin: 0; }
  .automatic-total-card { margin: 0; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .automatic-total-card > legend { padding: 0 8px; }
  .automatic-total-controls { display: flex; flex-wrap: wrap; gap: 10px 18px; }
  .automatic-total-control { display: flex; align-items: center; gap: 8px; min-height: 44px; font-weight: var(--ha-font-weight-bold, 700); }
  .default-total-card { margin: 0; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .default-total-card > legend { padding: 0 8px; }
  .default-total-controls { display: flex; flex-wrap: wrap; gap: 10px 18px; }
  .totals-migration fieldset { margin-block: 12px; min-width: 0; }
  .migration-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .default-total-control { display: flex; align-items: center; gap: 8px; min-height: 44px; font-weight: var(--ha-font-weight-bold, 700); }
  .native-total-status { color: var(--muted); }
  .aggregate-card { padding: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .aggregate-card > legend { padding: 0 8px; }
  .aggregate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 22px; }
  .aggregate-name-field { display: grid; align-content: start; gap: 4px; }
  .aggregate-fields label { display: grid; align-content: start; gap: 6px; font-weight: var(--ha-font-weight-bold, 700); }
  .aggregate-fields input, .aggregate-fields select { width: 100%; padding: 10px; border: 1px solid var(--border); }
  .aggregate-fields small { color: var(--muted); font-weight: var(--ha-font-weight-normal, 400); }
  .aggregate-id { margin: 0; color: var(--muted); font-size: 0.9em; }
  .aggregate-id code { color: inherit; }
  .aggregate-channels { margin: 18px 0 14px; }
  .aggregate-sources { margin: 18px 0; min-width: 0; }
  .aggregate-source-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .advanced-totals > .aggregate-list, .advanced-totals > p { margin: 14px; }
  .aggregate-channels > legend { font-size: var(--ha-font-size-l, 16px); }
  .aggregate-channel-groups { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .aggregate-channel-group { padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-small); background: var(--surface-alt); }
  .aggregate-channel-group > summary { font-weight: 600; }
  .aggregate-channel-group[open] > summary { margin-bottom: 8px; }
  .aggregate-channel-group > div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(44px, auto)); gap: 6px; }
  .aggregate-channel-group > div > span { display: block; grid-column: var(--ct-column); grid-row: var(--ct-row); }
  .aggregate-channel-option { display: flex; align-items: center; min-width: 0; min-height: 44px; gap: 7px; padding: 5px 8px; border: 1px solid var(--border); border-radius: var(--radius-small); background: var(--surface); cursor: pointer; overflow-wrap: anywhere; }
  .aggregate-channel-option input { flex: 0 0 auto; min-height: auto; margin: 0; }
  .aggregate-channel-option.selected { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
  .aggregate-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
  .aggregate-actions button { margin-left: auto; }
  .row-count { color: var(--muted); padding-left: 12px; }
  pre { max-height: 260px; overflow: auto; padding: 16px; color: var(--text); background: var(--surface-alt); border: 1px solid var(--border); border-radius: var(--radius-small); white-space: pre-wrap; }
  .config-diff { white-space: pre; font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; }
  .diff-line { display: block; min-width: max-content; }
  .diff-line.added { background: color-mix(in srgb, var(--success) 14%, var(--surface)); }
  .diff-line.removed { background: color-mix(in srgb, var(--danger) 14%, var(--surface)); }
  .status-list, .summary-list { display: grid; gap: 8px; }
  .confirmation-actions { display: flex; gap: 12px; min-width: 0; }
  .confirmation-actions button { white-space: normal; min-width: 0; }
  .action-footer:has(.confirmation-actions) { gap: 10px; }
  .install-stages { display: flex; flex-wrap: wrap; padding: 0; gap: 6px; list-style: none; }
  .install-stages li { padding: 3px 9px; border: 1px solid var(--border); border-radius: var(--radius-small); }
  .install-stages [aria-current="step"] { color: var(--on-accent); background: var(--accent); font-weight: 600; }
  .review-changes { overflow-wrap: anywhere; }
  .review-changes h3 { margin: 16px 0 4px; }
  .review-changes ul { margin: 0; padding-inline-start: 18px; }
  .review-table { overflow: auto; }
  .review-table td { overflow-wrap: anywhere; }
  .measurement-evidence article { margin: 8px 0; border: 1px solid var(--border); border-radius: var(--radius); padding: 12px; background: var(--surface); }
  .measurement-evidence h4 { margin: 0; }
  .measurement-evidence dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 8px; }
  .measurement-evidence dt { color: var(--muted); }
  .measurement-evidence dd { font-weight: 500; margin: 0; overflow-wrap: anywhere; }
  .measurement-evidence ul { columns: 220px; }
  .check-row { display: flex; align-items: center; gap: 10px; }
  .meter-settings-grid, .voltage-reference-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; max-width: 860px; }
  .meter-settings-grid label, .voltage-reference-card label { display: grid; gap: 6px; font-weight: var(--ha-font-weight-bold, 700); }
  .meter-settings-grid input, .meter-settings-grid select, .voltage-reference-card input, .voltage-reference-card select { width: 100%; padding: 10px; border: 1px solid var(--border); }
  .package-options-table { max-width: 760px; }
  .meter-settings-step > details { margin: 24px 0; }
  .voltage-options-content { display: grid; gap: 20px; padding: 16px; }
  .voltage-options-content h3, .voltage-options-content p { margin: 0; }
  .voltage-reference-card small { color: var(--muted); font-weight: var(--ha-font-weight-normal, 400); }
  .package-options-table th:not(:first-child), .package-options-table td { text-align: center; }
  .package-options-table input { width: 18px; height: 18px; }
  .voltage-reference-card { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .voltage-reference-column { display: grid; align-content: start; gap: 12px; }
  .reference-block { display: grid; max-width: 420px; gap: 12px; }
  .reference-block label { display: grid; gap: 6px; font-weight: var(--ha-font-weight-bold, 700); }
  .calibration-actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 18px 0 10px; }
  .calibration-step input { padding: 10px; border: 1px solid var(--border); }
  .group-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
  .group-grid section { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); overflow: hidden; }
  .group-grid h2 { margin: 0; padding: 10px; border-bottom: 1px solid var(--border); }
  .group-grid button { width: 33.333%; border-width: 0 1px 0 0; border-radius: 0; }
  .group-grid button.selected { color: var(--accent); border-color: var(--accent); }
  .progress-steps { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0; margin: 20px 0; padding: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); list-style: none; }
  .progress-steps li { display: flex; gap: 6px; padding: 8px; }
  .progress-steps .complete { color: var(--muted); background: var(--surface-alt); }
  .progress-steps .active { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); font-weight: var(--ha-font-weight-bold, 700); }
  .progress-steps .pending { color: var(--text); }
  .calibration-subprogress { max-width: 900px; margin: 0 0 20px; }
  .calibration-subprogress ol { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .calibration-subprogress li { min-height: auto; padding: 6px 10px; border: 1px solid var(--border); border-radius: var(--radius-small); }
  .calibration-subprogress li.current { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
  .calibration-subprogress li.completed { color: var(--success); border-color: var(--success); }
  .offset-stage-stepper { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin: 0 0 20px; padding: 0; list-style: none; }
  .offset-stage-stepper button { width: 100%; text-align: left; }
  .offset-stage-stepper .active button { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
  .offset-stage-stepper .complete button { color: var(--success); border-color: var(--success); }
  .offset-actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 18px 0; }
  .action-footer.offset-footer { display: grid; grid-template-columns: 1fr auto 1fr; gap: 12px; }
  .offset-footer > :first-child { justify-self: start; }
  .offset-footer > :last-child { justify-self: end; }
  .threshold-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 24px; margin: 12px 0; }
  .measurement-evidence { margin: 14px 0; padding: 12px 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface-alt); }
  .measurement-evidence h3 { margin-top: 0; }
  .measurement-evidence dl, .evidence-list, .upload-progress { display: grid; gap: 6px; }
  .job-progress { display: grid; gap: 6px; margin-top: 12px; }
  .job-progress progress { width: 100%; }
  details { margin-top: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); overflow: hidden; }
  summary { display: flex; align-items: center; padding: 12px 16px; cursor: pointer; font-weight: var(--ha-font-weight-bold, 700); }
  summary::-webkit-details-marker { display: none; }
  summary::before, button[aria-expanded]::after {
    content: "";
    display: inline-block;
    flex: none;
    width: .5em;
    height: .5em;
    border: solid currentColor;
    border-width: 0 2px 2px 0;
    transform: rotate(-45deg);
  }
  summary::before { margin-right: 10px; }
  button[aria-expanded]::after { margin-left: 4px; vertical-align: middle; }
  details[open] > summary::before, button[aria-expanded="true"]::after { transform: rotate(45deg); }
  .technical-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px 28px; padding: 0 16px 16px; }
  .action-footer { position: fixed; z-index: 2; right: 0; bottom: 0; left: 232px; display: flex; justify-content: space-between; padding: 14px 34px; background: var(--surface); border-top: 1px solid var(--border); box-shadow: 0 -2px 8px rgb(0 0 0 / 8%); }
  .action-footer.single { justify-content: flex-end; }
  .sr-status { position: fixed; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; } }
  @media (max-width: 720px) {
    .app { display: block; }
    aside.workflow { display: none; }
    aside.workflow.mobile-open { display: block; position: fixed; z-index: 5; inset: 0 18% 0 0; overflow-y: auto; box-shadow: 10px 0 24px rgb(0 0 0 / 28%); }
    main { padding: 22px 18px 92px; }
    .product-title { font-size: 23px; text-align: center; padding-bottom: 18px; border-bottom: 1px solid var(--border); }
    .mobile-progress { display: flex; justify-content: space-between; align-items: center; margin: 0 -18px 24px; padding: 12px 18px; background: var(--surface); border-bottom: 1px solid var(--border); }
    h1 { font-size: 22px; }
    .meter-row { grid-template-columns: minmax(0, 1fr); }
    .addon-options { grid-template-columns: repeat(7, minmax(42px, 1fr)); gap: 6px; }
    .addon-options label { min-height: 52px; }
    .ct-header { display: none; }
    .ct-row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .ct-row > * { min-width: 0; }
    .mobile-label { display: block; color: var(--muted); font-size: 12px; font-weight: 700; }
    .ct-detail, .technical-grid, .group-grid, .offset-stage-stepper, .threshold-grid, .meter-settings-grid, .voltage-reference-cards, .voltage-reference-card, .aggregate-fields, .aggregate-channel-groups { grid-template-columns: 1fr; }
    .default-total-controls { align-items: stretch; flex-direction: column; }
    .automatic-total-controls { align-items: stretch; flex-direction: column; }
    .aggregate-channel-group > div { grid-template-columns: 1fr; grid-template-rows: none; }
    .aggregate-channel-group > div > span { grid-column: auto; grid-row: auto; }
    .aggregate-source-options { grid-template-columns: 1fr; }
    .existing-configuration .status-list > div { grid-template-columns: 1fr; gap: 2px; }
    .aggregate-actions button { width: 100%; margin-left: 0; }
    .progress-steps { grid-template-columns: 1fr; gap: 8px; }
    .action-footer { left: 0; padding: 12px 18px; }
    .offset-step { padding-bottom: 84px; }
    .identity-strip, .confirmation-actions, .group-nav { align-items: stretch; flex-direction: column; }
    .evidence-table { display: block; overflow-x: auto; }
    .graph-status { min-height: calc(4.8em + 30px); }
  }
`;
function configurationModeFor(input) {
  if (input.runtimeOnly) return "runtime_only";
  if (input.semanticSource === "helper_managed" || input.journeyOrigin === "new_install") {
    return "helper_managed";
  }
  return "legacy_editable";
}
function workflowRoutes(context) {
  const routes = ["setup"];
  const legacy = context.configurationMode === "legacy_editable";
  if (legacy) routes.push("legacy-review");
  if (legacy && context.legacyChoice === null && !context.sessionState && !context.transactionPurpose && !context.offsetRecoveryPending && !context.restartVerification) return routes;
  const configurationEnabled = context.configurationMode !== "runtime_only" && (!legacy || context.legacyChoice === "manage_with_helper");
  if (configurationEnabled) routes.push("meter", "ct");
  if (context.transactionPurpose !== "offset_preparation" && (context.normalTransactionRequired || context.normalTransactionActive || context.normalTransactionVerified || context.transactionPurpose === "install_configuration")) {
    routes.push("install-configuration");
  }
  routes.push("calibration-plan");
  const calibrationActive = context.calibrationPlan === "standard" || context.calibrationPlan === "full" || context.sessionState !== null && context.sessionState !== "cancelled" || context.pendingCalibration || context.restartVerification || saveCalibrationRequired(context) || context.transactionPurpose === "offset_preparation";
  if (calibrationActive) {
    routes.push("safety");
    if (context.calibrationPlan === "full" || context.offsetRecoveryPending || context.transactionPurpose === "offset_preparation") routes.push("offset");
    if (context.transactionPurpose === "offset_preparation" && !routes.includes("install-configuration")) routes.push("install-configuration");
    routes.push("voltage", "current");
    if (restartRequired(context)) routes.push("restart");
    if (context.configurationMode !== "runtime_only" && saveCalibrationRequired(context)) {
      routes.push("save-calibration");
    }
  }
  if (context.calibrationPlan !== null || calibrationActive || context.completedWithoutCalibration) routes.push("summary");
  return routes;
}
function workflowPhases(context, activeRoute) {
  const routes = workflowRoutes(context);
  if (!routes.includes(activeRoute)) throw new Error(`invalid workflow route: ${activeRoute}`);
  const ids = [...new Set(routes.map((route) => phaseIdForRoute(route, context)))];
  const current = ids.indexOf(phaseIdForRoute(activeRoute, context));
  return ids.map((id2, index) => ({ id: id2, index, status: index < current && (id2 === "meter" && context.legacyChoice === "calibrate_only" || id2 === "calibration" && context.calibrationPlan === "keep_existing") ? "skipped" : statusFor(index, current) }));
}
function calibrationSubsteps(context, activeRoute) {
  const ids = ["calibration-plan"];
  if (context.calibrationPlan === "standard" || context.calibrationPlan === "full") {
    ids.push("safety");
    if (context.calibrationPlan === "full") ids.push("offset");
    ids.push("voltage", "current");
    if (restartRequired(context)) ids.push("restart");
  }
  const current = ids.indexOf(activeRoute);
  const completed = activeRoute === "save-calibration" || activeRoute === "summary";
  return ids.map((id2, index) => ({
    id: id2,
    status: completed ? "completed" : statusFor(index, current)
  }));
}
function previousWorkflowRoute(context, activeRoute) {
  const routes = workflowRoutes(context);
  const index = routes.indexOf(activeRoute);
  return index > 0 ? routes[index - 1] : null;
}
function resumeWorkflowRoute(context) {
  if (context.transactionPurpose === "offset_preparation") return "install-configuration";
  if (context.transactionPurpose === "offset_finalization") return "save-calibration";
  if (context.normalTransactionActive) return "install-configuration";
  if (context.sessionState === "safety_required" || context.sessionState === "preflight_failed") return "safety";
  if (context.gainRecoveryTarget) return context.gainRecoveryTarget;
  if (context.offsetConfigurationSelected && !context.offsetRecoveryPending) return "summary";
  if (context.offsetRecoveryPending) {
    return context.sessionState === "gains_verified_offsets_pending" || ["completed", "skipped"].includes(context.offsetDisposition ?? "") ? "save-calibration" : "offset";
  }
  if (context.transactionPurpose === "save_calibration" && (context.handoffAvailable || context.handoffInstalled)) {
    return "save-calibration";
  }
  if (context.sessionState === "applied_pending_restart_verification") return "restart";
  if (context.sessionState === "verified" || context.restartVerification) {
    return context.handoffAvailable ? "save-calibration" : "summary";
  }
  if (context.sessionState !== null) {
    if (context.calibrationPlan === "full" && !["completed", "skipped"].includes(context.offsetDisposition ?? "")) {
      return "offset";
    }
    return "voltage";
  }
  const routes = workflowRoutes(context);
  return routes.at(-1) === "summary" ? routes.at(-2) ?? "summary" : routes.at(-1) ?? "setup";
}
function restartRequired(context) {
  return !context.completedWithoutCalibration && (context.pendingCalibration || context.restartVerification || context.sessionState === "applied_pending_restart_verification" || context.sessionState === "verified");
}
function saveCalibrationRequired(context) {
  return context.offsetRecoveryPending || context.offsetConfigurationSelected || context.transactionPurpose === "offset_finalization" || context.handoffAvailable || context.handoffInstalled || context.transactionPurpose === "save_calibration";
}
function statusFor(index, current) {
  if (current < 0 || index > current) return "upcoming";
  return index < current ? "completed" : "current";
}
function phaseIdForRoute(route, context) {
  switch (route) {
    case "setup":
      return "device";
    case "legacy-review":
      return "meter";
    case "meter":
      return "meter";
    case "ct":
      return "meter";
    case "install-configuration":
      return context.transactionPurpose === "offset_preparation" ? "calibration" : "install-configuration";
    case "calibration-plan":
    case "safety":
    case "offset":
    case "voltage":
    case "current":
    case "restart":
      return "calibration";
    case "save-calibration":
      return "calibration";
    case "summary":
      return "complete";
    default:
      return assertNever(route);
  }
}
function assertNever(value) {
  throw new Error(`unhandled workflow value: ${String(value)}`);
}
const ROUTE_LABELS = {
  setup: "Choose meter",
  "legacy-review": "Review Existing Setup",
  meter: "Meter Settings",
  ct: "Circuits & CTs",
  "install-configuration": "Install Configuration",
  "calibration-plan": "Calibration — optional",
  safety: "Safety",
  offset: "Offset",
  voltage: "Voltage",
  current: "Current",
  restart: "Restart",
  "save-calibration": "Save Calibration",
  summary: "Summary"
};
const CALIBRATION_LABELS = {
  "calibration-plan": "Plan",
  safety: "Safety",
  offset: "Offset",
  voltage: "Voltage",
  current: "Current",
  restart: "Restart & verify"
};
const CIRCUITSETUP_PROJECT_PREFIX = "circuitsetup.6c-energy-meter";
const OFFICIAL_PROJECT_REMAINDERS = /* @__PURE__ */ new Set([
  "",
  "-ethernet",
  "-ethernet-waveshare",
  "-2-voltages",
  "-ethernet-2-voltages",
  "-2-voltages-ethernet",
  "-ethernet-waveshare-2-voltages",
  "-2-voltages-ethernet-waveshare"
]);
const REBIND_TIMEOUT_MS = 1e4;
const REBIND_RETRY_MS = 250;
const TOTAL_GRAPH_EDIT_DELAY_MS = 200;
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const offsetBoardLabel = (board) => board === 0 ? "Main Board" : `Add-on ${board}`;
const meterSettings = ({ authoritative: _authoritative, warnings: _warnings, ...meter }) => meter;
const profileNominalVoltage = (system) => system === "split_phase_120_240" ? 120 : system === "single_phase_230" ? 230 : null;
function isOfficialProjectName(value) {
  if (!value?.startsWith(CIRCUITSETUP_PROJECT_PREFIX)) return false;
  const suffix = value.slice(CIRCUITSETUP_PROJECT_PREFIX.length);
  const addons = [...suffix.matchAll(/-(?:[1-6])-addons?(?=-|$)/g)];
  if (addons.length > 1) return false;
  const addon = addons[0];
  const remainder = addon ? suffix.slice(0, addon.index) + suffix.slice(addon.index + addon[0].length) : suffix;
  return OFFICIAL_PROJECT_REMAINDERS.has(remainder);
}
class CircuitSetupPanel extends i$2 {
  constructor() {
    super(...arguments);
    this.hass = null;
    this.panel = null;
    this.api = null;
    this.accessScope = null;
    this.setup = null;
    this.step = "setup";
    this.surface = "workflow";
    this.homeStart = null;
    this.homeHistory = null;
    this.homeBlocked = false;
    this.homeTotals = false;
    this.liveFromCircuits = false;
    this.journeyOrigin = "existing_meter";
    this.configurationMode = null;
    this.existingConfigurationChoice = null;
    this.calibrationPlan = null;
    this.skipCircuitChanges = false;
    this.transactionPurpose = null;
    this.selectedDeviceId = null;
    this.existingCandidates = [];
    this.existingSearchComplete = false;
    this.existingInspection = null;
    this.inspectionToken = null;
    this.adoptionToken = null;
    this.topology = null;
    this.inventory = null;
    this.transaction = null;
    this.session = null;
    this.readings = new ReadingsFeed(() => this.requestUpdate());
    this.stabilityByTarget = /* @__PURE__ */ new Map();
    this.calibrationByTarget = /* @__PURE__ */ new Map();
    this.restartResult = null;
    this.completedWithoutChanges = false;
    this.configurationInstalled = false;
    this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
    this.offsetResultByTarget = /* @__PURE__ */ new Map();
    this.calibrationHandoff = false;
    this.handoffDeclined = false;
    this.addonCount = 0;
    this.packageOptions = newInstallPackageOptions(0);
    this.packageCapabilities = [];
    this.calibrationPreparation = null;
    this.sourcePackageOptions = newInstallPackageOptions(0);
    this.packageOptionsTouched = false;
    this.connection = "wifi";
    this.meterSettingsDraft = null;
    this.calibrationMeterSettings = null;
    this.calibrationInventory = null;
    this.meterConfiguration = null;
    this.verifiedMeterConfiguration = null;
    this.sourceMeterConfiguration = null;
    this.multiReferencePreparationAcknowledged = false;
    this.meterProfileConfirmed = false;
    this.meterFrequencyTouched = false;
    this.meterNominalVoltageTouched = /* @__PURE__ */ new Set();
    this.canonicalConfigurationChanged = false;
    this.legacyCircuitSemanticsConfirmed = false;
    this.totalGraphPreview = null;
    this.totalGraphState = "ready";
    this.issuedAutomaticSettings = [];
    this.acceptedAutomaticInputs = null;
    this.board = 0;
    this.group = 0;
    this.channel = 1;
    this.voltageReferences = /* @__PURE__ */ new Map();
    this.currentReferences = /* @__PURE__ */ new Map();
    this.reportingMultiplier = null;
    this.safetyAcknowledged = false;
    this.offsetStage = 1;
    this.offsetAcknowledged = [false, false];
    this.offsetRetryConfirmed = false;
    this.offsetBackupAcknowledged = false;
    this.offsetPreparation = null;
    this.offsetFinalization = null;
    this.drafts = /* @__PURE__ */ new Map();
    this.reviewCorrection = null;
    this.labelReview = null;
    this.overview = null;
    this.labelOnly = false;
    this.savedLabels = /* @__PURE__ */ new Map();
    this.labelEdits = /* @__PURE__ */ new Map();
    this.previousDraft = null;
    this.originalDrafts = /* @__PURE__ */ new Map();
    this.storageWarning = false;
    this.graphError = "";
    this.search = "";
    this.selectedChannels = /* @__PURE__ */ new Set();
    this.totalsOpen = false;
    this.error = "";
    this.announcement = "";
    this.firmwareIndex = null;
    this.firmwareCatalogState = "idle";
    this.firmwareCatalogError = "";
    this.selectedEspHomeVersion = null;
    this.resolvedFirmwareOptions = [];
    this.firmwareFetchController = null;
    this.setupDeviceIds = /* @__PURE__ */ new Set();
    this.unsubs = [];
    this.connectionGeneration = 0;
    this.operationGeneration = 0;
    this.transactionSubscriptionScope = 0;
    this.sessionSubscriptionScope = 0;
    this.transactionUnsub = null;
    this.sessionUnsub = null;
    this.setupUnsub = null;
    this.sessionStarting = false;
    this.pendingAction = "";
    this.importFailedDeviceId = null;
    this.newInstallDeviceId = null;
    this.voltageBusy = false;
    this.offsetBusy = false;
    this.finishBusy = false;
    this.restartBusy = false;
    this.voltageSkipped = false;
    this.currentSkipped = false;
    this.mobileStepsOpen = false;
    this.focusHeading = false;
    this.lastFocusedError = "";
    this.inspectionTargetId = null;
  }
  static {
    this.styles = [panelStyles, editorStyles, meterStyles];
  }
  static {
    this.properties = {
      hass: { attribute: false },
      panel: { attribute: false }
    };
  }
  connectedCallback() {
    super.connectedCallback();
    const generation = ++this.connectionGeneration;
    this.loadFirmwareIndex();
    void this.ensureApi(generation);
  }
  disconnectedCallback() {
    window.clearTimeout(this.totalGraphTimer);
    this.readings.stop();
    ++this.connectionGeneration;
    ++this.operationGeneration;
    ++this.transactionSubscriptionScope;
    ++this.sessionSubscriptionScope;
    for (const unsub of this.unsubs.splice(0)) {
      try {
        unsub();
      } catch {
      }
    }
    this.transactionUnsub = null;
    this.sessionUnsub = null;
    this.setupUnsub = null;
    this.api = null;
    this.firmwareFetchController?.abort();
    this.firmwareFetchController = null;
    this.firmwareIndex = null;
    this.firmwareCatalogState = "idle";
    this.firmwareCatalogError = "";
    this.resolvedFirmwareOptions = [];
    this.setupDeviceIds = /* @__PURE__ */ new Set();
    this.existingCandidates = [];
    this.existingSearchComplete = false;
    this.existingInspection = null;
    this.calibrationPreparation = null;
    this.inspectionToken = null;
    this.adoptionToken = null;
    this.newInstallDeviceId = null;
    this.pendingAction = "";
    super.disconnectedCallback();
  }
  willUpdate(changed) {
    if (!(changed.has("hass") || changed.has("panel"))) return;
    const scope = JSON.stringify([this.hass?.user?.id, this.panel?.config.entry_id]);
    if (this.accessScope !== null && scope !== this.accessScope) {
      ++this.connectionGeneration;
      this.clearSetupSubscription();
      this.selectDevice(null);
      this.api = null;
      this.setup = null;
      this.step = "setup";
      this.pendingAction = "";
      this.error = this.announcement = "";
    }
    this.accessScope = scope;
  }
  updated(changed) {
    if ((changed.has("hass") || changed.has("panel")) && this.isConnected) void this.ensureApi(this.connectionGeneration);
    const streaming = this.surface === "live" || this.surface === "workflow" && ["calibration-plan", "voltage", "current"].includes(this.step);
    if (this.isConnected) this.readings.sync(this.api, streaming && this.overview ? this.selectedDeviceId : null, this.surface === "live");
    if (!this.error) this.lastFocusedError = "";
    if (this.error && this.error !== this.lastFocusedError) {
      this.lastFocusedError = this.error;
      this.shadowRoot?.querySelector("[role=alert]")?.focus();
    } else if (this.focusHeading) {
      this.focusHeading = false;
      const heading = this.shadowRoot?.querySelector("#step-heading");
      heading?.scrollIntoView?.({ block: "start" });
      heading?.focus({ preventScroll: true });
    }
  }
  async ensureApi(generation) {
    if (this.api || !this.isConnected || !this.hass || !this.panel?.config.entry_id) return;
    const api = new HelperApi(this.hass, this.panel.config.entry_id);
    this.api = api;
    this.error = "";
    try {
      const setup2 = await api.setupStatus();
      if (!this.owns(generation, api)) return;
      this.setup = setup2;
      this.setupDeviceIds = new Set(setup2.devices.map((device2) => device2.entry_id));
      const intent = this.setup.installer_intent;
      if (intent) {
        this.addonCount = intent.addon_count;
        this.connection = intent.connection_type;
        this.packageOptions = intent.power_quality && intent.status_fields ? { power_quality: [...intent.power_quality], status_fields: [...intent.status_fields] } : newInstallPackageOptions(intent.addon_count);
        this.sourcePackageOptions = newInstallPackageOptions(intent.addon_count);
        this.refreshFirmwareOptions();
      }
      if (this.setup.devices.length && !this.selectedDeviceId) {
        const bound = this.setup.devices.find((device2) => device2.entry_id === this.setup?.bound_device_id);
        if (bound) await this.configureDevice(bound.entry_id);
      }
      await this.subscribeSetup(generation, api);
      if (this.transaction) await this.subscribeTransaction(generation);
      if (this.session && this.session.state !== "cancelled") await this.subscribeSession(generation);
    } catch (error) {
      if (this.owns(generation, api)) {
        this.fail(error, "Setup status could not be loaded.");
        if (this.setupUnsub === null) this.api = null;
      }
    }
    this.requestUpdate();
  }
  owns(generation, api) {
    return this.isConnected && generation === this.connectionGeneration && api === this.api;
  }
  ownsFirmwareCatalog(generation, controller) {
    return this.isConnected && generation === this.connectionGeneration && controller === this.firmwareFetchController;
  }
  async subscribeSetup(generation, api) {
    await this.ownSubscription(api.subscribeSetup((snapshot) => {
      if (!this.owns(generation, api)) return;
      this.receiveSetupSnapshot(snapshot, true);
    }), generation, api, () => this.setupUnsub === null, (unsubscribe) => {
      this.setupUnsub = unsubscribe;
    });
  }
  receiveSetupSnapshot(snapshot, allowAutomaticImport) {
    const wasEmpty = this.setupDeviceIds.size === 0;
    const discovered = snapshot.devices.filter((device2) => !this.setupDeviceIds.has(device2.entry_id)).sort((first, second) => first.entry_id.localeCompare(second.entry_id));
    const eligible = discovered.filter((device2) => isOfficialProjectName(device2.project_name));
    this.setup = snapshot;
    this.setupDeviceIds = new Set(snapshot.devices.map((device2) => device2.entry_id));
    if (this.pendingAction) {
      this.requestUpdate();
      return;
    }
    if (this.surface !== "workflow" || this.step !== "setup" || this.topology) return this.requestUpdate();
    if (this.selectedDeviceId || this.existingSearchComplete || this.existingInspection) return this.requestUpdate();
    const bound = snapshot.devices.find((device2) => device2.entry_id === snapshot.bound_device_id);
    if (bound) {
      void this.configureDevice(bound.entry_id);
      return;
    }
    if (snapshot.bound_device_id) return this.requestUpdate();
    const candidate = eligible[0];
    if (!candidate) return this.requestUpdate();
    if (allowAutomaticImport && wasEmpty && snapshot.devices.length === 1 && candidate.importable && !candidate.configuration) {
      const deviceId = candidate.entry_id;
      this.selectDevice(deviceId);
      this.announcement = "Device added to Home Assistant. Importing into ESPHome Builder…";
      void this.adopt(deviceId);
      return;
    }
    this.announcement = snapshot.devices.length > 1 ? "Multiple CircuitSetup meters were discovered. Choose one to import." : "CircuitSetup energy meter discovered.";
    this.requestUpdate();
  }
  loadFirmwareIndex() {
    if (this.firmwareCatalogState === "loading" || this.firmwareIndex) return;
    const generation = this.connectionGeneration;
    const controller = new AbortController();
    this.firmwareFetchController?.abort();
    this.firmwareFetchController = controller;
    this.firmwareCatalogState = "loading";
    this.firmwareCatalogError = "";
    this.requestUpdate();
    void fetchFirmwareIndex(globalThis.fetch, controller.signal).then((index) => {
      if (!this.ownsFirmwareCatalog(generation, controller)) return;
      this.firmwareIndex = index;
      this.firmwareFetchController = null;
      this.firmwareCatalogState = "ready";
      this.refreshFirmwareOptions();
    }).catch(() => {
      if (!this.ownsFirmwareCatalog(generation, controller)) return;
      this.firmwareFetchController = null;
      this.firmwareCatalogState = "error";
      this.firmwareCatalogError = "Firmware catalog could not be loaded.";
      this.requestUpdate();
    });
  }
  refreshFirmwareOptions() {
    const options = this.firmwareIndex ? resolveFirmwareOptions(this.firmwareIndex, this.addonCount, this.connection) : [];
    const previous = this.selectedEspHomeVersion;
    const selected = chooseFirmwareVersion(options, previous);
    this.resolvedFirmwareOptions = options;
    this.selectedEspHomeVersion = selected;
    if (previous && selected !== previous) this.announcement = selected ? `Firmware version changed to ${selected}.` : "No firmware version is available for this hardware.";
    this.requestUpdate();
  }
  selectFirmwareVersion(version) {
    if (!this.resolvedFirmwareOptions.some((option) => option.version === version)) return;
    this.selectedEspHomeVersion = version;
    this.requestUpdate();
  }
  retryFirmwareIndex() {
    this.firmwareCatalogError = "";
    this.firmwareCatalogState = "idle";
    this.requestUpdate();
    this.loadFirmwareIndex();
  }
  selectedFirmware() {
    return this.resolvedFirmwareOptions.find((option) => option.version === this.selectedEspHomeVersion) ?? null;
  }
  ownsOperation(generation, api, deviceId) {
    return generation === this.operationGeneration && api === this.api && deviceId === this.selectedDeviceId;
  }
  ownsInspection(token, api, deviceId = null) {
    return this.isConnected && api === this.api && token === this.inspectionToken && (deviceId === null || deviceId === this.inspectionTargetId);
  }
  async ownSubscription(pending, generation, api, isCurrent = () => true, onOwned = () => void 0) {
    const unsubscribe = await pending;
    if (!this.owns(generation, api) || !isCurrent()) {
      try {
        unsubscribe();
      } catch {
      }
      return;
    }
    this.unsubs.push(unsubscribe);
    onOwned(unsubscribe);
  }
  clearSubscription(kind) {
    if (kind === "transaction") ++this.transactionSubscriptionScope;
    else ++this.sessionSubscriptionScope;
    const unsubscribe = kind === "transaction" ? this.transactionUnsub : this.sessionUnsub;
    if (kind === "transaction") this.transactionUnsub = null;
    else this.sessionUnsub = null;
    if (!unsubscribe) return;
    const index = this.unsubs.indexOf(unsubscribe);
    if (index >= 0) this.unsubs.splice(index, 1);
    try {
      unsubscribe();
    } catch {
    }
  }
  clearSetupSubscription() {
    const unsubscribe = this.setupUnsub;
    this.setupUnsub = null;
    if (!unsubscribe) return;
    const index = this.unsubs.indexOf(unsubscribe);
    if (index >= 0) this.unsubs.splice(index, 1);
    try {
      unsubscribe();
    } catch {
    }
  }
  resetCalibrationRun() {
    this.readings.tracker.clear();
    this.calibrationMeterSettings = null;
    this.calibrationInventory = null;
    this.safetyAcknowledged = false;
    this.stabilityByTarget = /* @__PURE__ */ new Map();
    this.calibrationByTarget = /* @__PURE__ */ new Map();
    this.restartResult = null;
    this.completedWithoutChanges = false;
    this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
    this.offsetResultByTarget = /* @__PURE__ */ new Map();
    this.calibrationHandoff = false;
    this.handoffDeclined = false;
    this.group = 0;
    this.channel = 1;
    this.voltageReferences = /* @__PURE__ */ new Map();
    this.currentReferences = /* @__PURE__ */ new Map();
    this.reportingMultiplier = null;
    this.offsetStage = 1;
    this.offsetAcknowledged = [false, false];
    this.offsetRetryConfirmed = false;
    this.offsetBackupAcknowledged = false;
    this.offsetPreparation = null;
    this.offsetFinalization = null;
    this.finishBusy = false;
    this.restartBusy = false;
    this.voltageSkipped = false;
    this.currentSkipped = false;
  }
  selectDevice(deviceId) {
    window.clearTimeout(this.totalGraphTimer);
    this.readings.stop();
    ++this.operationGeneration;
    this.inspectionToken = null;
    this.inspectionTargetId = null;
    this.adoptionToken = null;
    this.clearSubscription("transaction");
    this.clearSubscription("session");
    const isNewInstall = deviceId !== null && deviceId === this.newInstallDeviceId;
    this.selectedDeviceId = deviceId;
    this.surface = "workflow";
    this.homeStart = null;
    this.homeHistory = null;
    this.homeBlocked = false;
    this.homeTotals = false;
    this.existingCandidates = [];
    this.existingSearchComplete = false;
    this.existingInspection = null;
    if (deviceId !== this.newInstallDeviceId) this.newInstallDeviceId = null;
    this.journeyOrigin = isNewInstall ? "new_install" : "existing_meter";
    this.configurationMode = null;
    this.existingConfigurationChoice = null;
    this.calibrationPlan = null;
    this.skipCircuitChanges = false;
    this.transactionPurpose = null;
    this.topology = null;
    this.packageCapabilities = [];
    this.calibrationPreparation = null;
    this.inventory = null;
    this.transaction = null;
    this.reviewCorrection = null;
    this.session = null;
    this.drafts = /* @__PURE__ */ new Map();
    this.labelReview = null;
    this.overview = null;
    this.labelOnly = false;
    this.labelEdits.clear();
    this.savedLabels.clear();
    this.originalDrafts.clear();
    this.previousDraft = null;
    this.storageWarning = false;
    this.search = "";
    this.selectedChannels.clear();
    this.totalsOpen = false;
    this.graphError = "";
    this.meterSettingsDraft = null;
    this.meterConfiguration = null;
    this.verifiedMeterConfiguration = null;
    this.sourceMeterConfiguration = null;
    this.packageOptionsTouched = false;
    this.multiReferencePreparationAcknowledged = false;
    this.meterProfileConfirmed = false;
    this.meterFrequencyTouched = false;
    this.meterNominalVoltageTouched = /* @__PURE__ */ new Set();
    this.canonicalConfigurationChanged = false;
    this.configurationInstalled = false;
    this.totalGraphPreview = null;
    this.totalGraphState = "ready";
    this.issuedAutomaticSettings = [];
    this.acceptedAutomaticInputs = null;
    this.board = 0;
    this.resetCalibrationRun();
  }
  showTopology(topology2) {
    this.topology = topology2;
    const selectedProject = this.selectedProjectName();
    const projectMismatch = selectedProject !== null && selectedProject !== "unknown" && topology2.project_name !== selectedProject;
    this.error = topologyMismatch(topology2) || projectMismatch ? "Topology mismatch" : "";
    this.requestUpdate();
  }
  showTopologyResult(result) {
    if ("topology" in result && result.topology) {
      if (result.package_options) {
        if (this.selectedDeviceId !== this.newInstallDeviceId) {
          this.packageOptions = {
            power_quality: [...result.package_options.power_quality],
            status_fields: [...result.package_options.status_fields]
          };
        }
        this.sourcePackageOptions = {
          power_quality: [...result.package_options.power_quality],
          status_fields: [...result.package_options.status_fields]
        };
      }
      this.packageCapabilities = result.package_capabilities ? [...result.package_capabilities] : [];
      this.calibrationPreparation = result.calibration_preparation ?? null;
      this.showTopology(result.topology);
    } else {
      this.sourcePackageOptions = null;
      this.packageCapabilities = [];
      this.calibrationPreparation = null;
      this.showTopology(result);
    }
  }
  setAddonCount(value) {
    this.addonCount = value;
    this.packageOptions = resizePackageOptions(this.packageOptions, value);
    this.sourcePackageOptions = newInstallPackageOptions(value);
    this.packageCapabilities = [];
    this.refreshFirmwareOptions();
  }
  initializeInventory(inventory) {
    const configured = new Map(this.meterConfiguration?.configuration.channels.map((channel) => [channel.channel, channel]) ?? []);
    this.inventory = { ...inventory, channels: inventory.channels.map((channel) => {
      const settings = configured.get(channel.channel);
      return settings && this.configurationMode !== "legacy_editable" ? {
        ...channel,
        name: settings.name,
        selected_model_id: settings.model_id,
        reporting_multiplier: settings.reporting_multiplier,
        display_label: settings.custom_label,
        selection_verified_against_config: true,
        stored_selection_present: true
      } : channel;
    }) };
    this.drafts = new Map(this.inventory.channels.map((channel) => {
      const settings = configured.get(channel.channel);
      const original = this.sourceMeterConfiguration?.meter.configuration.channels.find((item) => item.channel === channel.channel);
      const legacyEdit = this.configurationMode === "legacy_editable" && settings && original && (settings.model_id !== original.model_id || settings.reporting_multiplier !== original.reporting_multiplier || settings.custom_gain_ct !== original.custom_gain_ct);
      const modelId = legacyEdit ? settings.model_id : channel.selected_model_id ?? settings?.model_id ?? "";
      const preset = inventory.catalog.presets.find((item) => item.model_id === modelId);
      return [channel.channel, {
        name: settings?.name ?? channel.name,
        modelId,
        multiplier: legacyEdit ? settings.reporting_multiplier : channel.reporting_multiplier,
        customGainCt: modelId === "custom" ? settings?.custom_gain_ct ?? channel.raw_gain_ct * channel.reporting_multiplier : void 0,
        burdenAcknowledged: settings?.burden_output_acknowledged ?? (channel.selection_verified_against_config && (modelId === "custom" || preset?.requires_burden_jumper_cut === true)),
        expanded: false,
        preserveExistingGain: this.configurationMode === "legacy_editable" && !legacyEdit && !channel.selection_verified_against_config && channel.raw_gain_ct > 0,
        multiplierMode: "automatic"
      }];
    }));
    this.error = "";
    this.requestUpdate();
  }
  showInventory(inventory) {
    this.initializeInventory(inventory);
    const routes = workflowRoutes(this.workflowContext());
    this.navigate(routes.includes("ct") ? "ct" : this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === null ? "legacy-review" : "calibration-plan");
  }
  acceptInstalledDrafts() {
    if (!this.inventory) return;
    this.inventory = { ...this.inventory, channels: this.inventory.channels.map((channel) => {
      const draft = this.drafts.get(channel.channel);
      if (!draft) return channel;
      if (draft.preserveExistingGain) return { ...channel, name: draft.name.trim() };
      const preset = this.inventory.catalog.presets.find((item) => item.model_id === draft.modelId);
      const gain = preset?.default_gain_ct ?? draft.customGainCt;
      return {
        ...channel,
        name: draft.name.trim(),
        selected_model_id: draft.modelId,
        reporting_multiplier: draft.multiplier,
        raw_gain_ct: gain === void 0 ? channel.raw_gain_ct : Math.round(gain / draft.multiplier),
        display_label: draft.modelId === "custom" ? draft.name.trim() || null : null,
        selection_verified_against_config: true,
        stored_selection_present: true
      };
    }) };
  }
  workflowContext() {
    const runtimeOnly = this.configurationMode === "runtime_only" || this.configurationMode === null && !this.selectedConfigurationAvailable() && this.meterConfiguration === null;
    const mode = this.configurationMode ?? configurationModeFor({
      journeyOrigin: this.journeyOrigin,
      semanticSource: this.meterConfiguration?.capabilities.semantic_source ?? null,
      runtimeOnly
    });
    const purpose = this.transaction?.purpose ?? this.transactionPurpose;
    const normalTransaction = purpose === "install_configuration" ? this.transaction : null;
    return {
      configurationMode: mode,
      legacyChoice: this.existingConfigurationChoice,
      calibrationPlan: this.completedWithoutChanges ? "keep_existing" : this.session?.state !== "cancelled" ? this.session?.calibration_plan ?? this.calibrationPlan : this.calibrationPlan,
      normalTransactionRequired: this.hasCanonicalChanges() || normalTransaction !== null,
      normalTransactionActive: normalTransaction !== null && !["verified", "rolled_back"].includes(normalTransaction.state),
      normalTransactionVerified: normalTransaction?.state === "verified",
      transactionPurpose: purpose,
      sessionState: this.session?.state ?? null,
      offsetDisposition: this.session?.offset_disposition ?? null,
      pendingCalibration: this.session?.has_pending_calibration ?? false,
      gainRecoveryTarget: this.session?.gain_recovery?.target ?? null,
      restartVerification: this.restartResult !== null,
      handoffAvailable: this.restartResult?.source_handoff_available ?? false,
      handoffInstalled: this.restartResult?.source_handoff_firmware_installed ?? false,
      completedWithoutCalibration: this.completedWithoutChanges,
      offsetRecoveryPending: this.offsetRecoveryPending(),
      offsetConfigurationSelected: this.offsetFinalization?.configuration_selected === true
    };
  }
  showState(step) {
    this.navigate(step, true);
  }
  navigate(step, controlledRecovery = false) {
    if (!controlledRecovery && !workflowRoutes(this.workflowContext()).includes(step)) {
      this.fail(new Error(), "That workflow step is not available for the selected meter.");
      return;
    }
    this.surface = "workflow";
    if (step !== "ct") this.labelReview = null;
    if (step !== "ct") this.totalsOpen = false;
    if (step === "calibration-plan") this.calibrationPlan = null;
    this.step = step;
    this.error = "";
    this.mobileStepsOpen = false;
    this.focusHeading = true;
    this.requestUpdate();
  }
  navigationBusy() {
    return Boolean(this.pendingAction) || this.sessionStarting || this.voltageBusy || this.offsetBusy || this.finishBusy || this.restartBusy;
  }
  back() {
    if (this.navigationBusy()) return;
    if (this.homeStart === this.step && !this.transaction && !this.session && this.overview) {
      this.showHome();
      return;
    }
    if (this.step === "calibration-plan" && this.skipCircuitChanges) {
      this.calibrationPlan = null;
      this.navigate("ct");
      return;
    }
    if ((this.step === "install-configuration" || this.step === "save-calibration") && !this.transaction) {
      const routes = workflowRoutes(this.workflowContext());
      this.navigate(this.step === "save-calibration" && routes.includes("restart") ? "restart" : routes.includes("ct") ? "ct" : "calibration-plan");
      return;
    }
    const previous = previousWorkflowRoute(this.workflowContext(), this.step);
    if (previous === null) return;
    if (this.step === "safety") void this.cancelSession(previous);
    else if (this.step === "install-configuration" || this.step === "save-calibration") {
      void this.backFromBuild();
    } else this.navigate(previous);
  }
  returnToSetup() {
    if (this.navigationBusy() || !canLeaveTransaction(this.transaction) || this.restartResult?.source_handoff_firmware_installed && this.restartResult.source_authority !== "configuration") return;
    if (this.transaction && this.transaction.state !== "verified") {
      void this.backFromBuild().then(() => {
        if (!this.error && !this.transaction) this.returnToSetup();
      });
      return;
    }
    if (this.session && this.session.state !== "cancelled") void this.cancelSession("setup");
    else {
      this.selectDevice(null);
      this.navigate("setup");
    }
  }
  async configureDevice(deviceId) {
    if (this.pendingAction) return;
    const device2 = this.setup?.devices.find((item) => item.entry_id === deviceId);
    if (device2 && this.setup?.bound_device_id !== deviceId && !isOfficialProjectName(device2.project_name)) {
      await this.inspectExistingMeter(deviceId);
      return;
    }
    if (this.setup?.bound_device_id !== void 0 && this.setup.bound_device_id !== deviceId) {
      const runtimeOnly = Boolean(device2 && isOfficialProjectName(device2.project_name) && !device2.configuration && !device2.importable);
      await this.adopt(deviceId, runtimeOnly);
      return;
    }
    this.newInstallDeviceId = null;
    this.selectDevice(deviceId);
    this.pendingAction = `topology:${deviceId}`;
    this.requestUpdate();
    try {
      await this.loadTopology();
    } finally {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  selectedProjectVersion() {
    return this.setup?.devices.find((device2) => device2.entry_id === this.selectedDeviceId)?.project_version ?? null;
  }
  selectedProjectName() {
    return this.setup?.devices.find((device2) => device2.entry_id === this.selectedDeviceId)?.project_name ?? null;
  }
  selectedConfiguration() {
    return this.setup?.devices.find((device2) => device2.entry_id === this.selectedDeviceId)?.configuration ?? null;
  }
  selectedConfigurationAvailable() {
    return this.selectedConfiguration() !== null || this.setup?.configuration_authoritative !== false;
  }
  showRecovery(state) {
    if (state === "calibration_outcome_indeterminate") {
      this.navigate("current", true);
      this.calibrationByTarget = new Map(this.calibrationByTarget).set(`current:${this.channel}`, {
        state,
        group_key: "",
        phase: null,
        changed_channels: [],
        iteration: 1,
        before_values: [],
        after_values: [],
        error_percent_values: [],
        gain_evidence: null,
        restore_evidence: null,
        retry_allowed: false
      });
    } else {
      this.navigate("restart", true);
      if (this.session) this.session = { ...this.session, state };
      else this.error = "Restart verification failed; review rollback and recovery evidence.";
    }
    this.requestUpdate();
  }
  async rescan() {
    if (!this.api && !this.pendingAction) await this.ensureApi(this.connectionGeneration);
    if (!this.api || this.pendingAction) return;
    this.pendingAction = "rescan";
    this.requestUpdate();
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const setupDeviceIds = new Set(this.setupDeviceIds);
    const generation = ++this.operationGeneration;
    await this.run(async () => {
      if (deviceId === null || this.setup?.bound_device_id !== deviceId) {
        await api.setInstallerIntent(
          this.addonCount,
          this.connection,
          this.selectedFirmware(),
          this.packageOptions,
          null,
          null
        );
      }
      if (!this.ownsOperation(generation, api, deviceId)) return;
      const setup2 = await api.rescan();
      if (!this.ownsOperation(generation, api, deviceId)) return;
      this.pendingAction = "";
      this.setupDeviceIds = setupDeviceIds;
      this.receiveSetupSnapshot(setup2, true);
      if (!setup2.devices.length) {
        this.announcement = "No compatible meter found. Check the network and rescan.";
      }
    }, "Rescan failed.", () => this.ownsOperation(generation, api, deviceId));
    if (this.pendingAction === "rescan") this.pendingAction = "";
    this.requestUpdate();
  }
  async findExistingMeters() {
    if (!this.api || this.pendingAction) return;
    this.pendingAction = "find-existing";
    this.existingCandidates = [];
    this.existingSearchComplete = false;
    this.existingInspection = null;
    this.requestUpdate();
    const api = this.api;
    const token = {};
    this.inspectionToken = token;
    this.inspectionTargetId = null;
    await this.run(async () => {
      const candidates = await api.listExistingMeters();
      if (!this.ownsInspection(token, api)) return;
      this.existingCandidates = candidates;
      this.existingSearchComplete = true;
      this.announcement = candidates.length ? "Select an ESPHome meter to inspect." : "Could not find any more CircuitSetup energy meters";
    }, "Could not find any more CircuitSetup energy meters", () => this.ownsInspection(token, api));
    if (this.ownsInspection(token, api)) {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async inspectExistingMeter(deviceId) {
    if (!this.api || this.pendingAction) return;
    this.pendingAction = `inspect:${deviceId}`;
    this.existingInspection = null;
    this.error = "";
    this.requestUpdate();
    const api = this.api;
    const token = {};
    this.inspectionToken = token;
    this.inspectionTargetId = deviceId;
    await this.run(async () => {
      const inspection = await api.inspectExistingMeter(deviceId);
      if (!this.ownsInspection(token, api, deviceId)) return;
      this.existingInspection = inspection;
      this.announcement = "The selected meter passed live identity and topology inspection. Review it before adoption.";
    }, "This ESPHome meter could not be safely inspected.", () => this.ownsInspection(token, api, deviceId));
    if (this.ownsInspection(token, api, deviceId)) {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async adopt(deviceId = this.selectedDeviceId, runtimeOnly = false) {
    if (!this.api || !deviceId || this.pendingAction) return;
    const inspected = this.existingInspection?.device.entry_id === deviceId;
    const api = this.api;
    const token = {};
    this.adoptionToken = token;
    const ownsAdoption = () => this.isConnected && api === this.api && token === this.adoptionToken;
    let generation = null;
    const owns = () => generation === null ? ownsAdoption() : this.ownsOperation(generation, api, deviceId);
    const connectionGeneration = this.connectionGeneration;
    this.pendingAction = `adopt:${deviceId}`;
    this.importFailedDeviceId = null;
    this.error = "";
    this.requestUpdate();
    let fallback = "Adoption is unavailable for this meter.";
    try {
      const adoption = await api.adoptDevice(deviceId, runtimeOnly);
      if (!ownsAdoption()) return;
      if (deviceId !== this.selectedDeviceId) {
        this.selectDevice(deviceId);
        this.adoptionToken = token;
      }
      this.newInstallDeviceId = !inspected && adoption.imported === true ? deviceId : null;
      this.journeyOrigin = this.newInstallDeviceId === deviceId ? "new_install" : "existing_meter";
      generation = ++this.operationGeneration;
      this.clearSetupSubscription();
      const setup2 = await this.waitForBinding(api, deviceId, generation);
      if (!owns()) return;
      this.setup = setup2;
      this.setupDeviceIds = new Set(setup2.devices.map((device2) => device2.entry_id));
      fallback = "Meter setup could not be loaded.";
      await this.subscribeSetup(connectionGeneration, api);
      if (!owns()) return;
      if (runtimeOnly) {
        this.configurationMode = "runtime_only";
      } else {
        fallback = "Meter settings could not be loaded.";
        const importedConfiguration = await api.getMeterConfiguration(deviceId);
        if (!owns()) return;
        this.setMeterConfiguration(importedConfiguration);
      }
      fallback = "Topology evidence could not be loaded.";
      const result = await api.getTopology(deviceId);
      if (!owns()) return;
      this.importFailedDeviceId = null;
      this.existingInspection = null;
      this.announcement = runtimeOnly ? "Meter selected for calibration." : "Meter imported into ESPHome Builder.";
      this.showTopologyResult(result);
      await this.loadOverview(api, deviceId, generation);
      if (!owns()) return;
      fallback = "Saved work could not be loaded.";
      await this.restoreActiveWork(api, deviceId, generation);
    } catch (error) {
      if (!owns()) return;
      this.importFailedDeviceId = deviceId;
      const message = error.code === "device_busy" ? "Finish or cancel current work before importing another meter." : error instanceof Error && error.message === "helper rebind timed out" ? runtimeOnly ? "Home Assistant is still reconnecting. Retry opening calibration or reload the helper." : "Import completed, but Home Assistant is still reconnecting. Retry import or reload the helper." : this.safeErrorMessage(error, fallback);
      this.fail(error, message);
    } finally {
      if (owns()) {
        this.adoptionToken = null;
        this.pendingAction = "";
        this.requestUpdate();
      }
    }
  }
  async waitForBinding(api, deviceId, generation) {
    const deadline = Date.now() + REBIND_TIMEOUT_MS;
    while (this.ownsOperation(generation, api, deviceId)) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      try {
        const snapshot = await Promise.race([
          api.setupStatus(),
          wait(remaining).then(() => {
            throw new Error("helper rebind timed out");
          })
        ]);
        if (snapshot.bound_device_id === deviceId) return snapshot;
      } catch (error) {
        if (error.code !== "capability_unavailable") throw error;
      }
      if (Date.now() >= deadline) break;
      await wait(Math.min(REBIND_RETRY_MS, deadline - Date.now()));
    }
    throw new Error("helper rebind timed out");
  }
  async loadOverview(api, deviceId, generation) {
    try {
      const overview2 = await api.getMeterOverview(deviceId);
      if (!this.ownsOperation(generation, api, deviceId)) return;
      this.overview = overview2;
      this.savedLabels = new Map(overview2.ha_labels.flatMap(({ channel, name }) => name ? [[channel, name]] : []));
    } catch {
    }
  }
  showHome(blocked = false) {
    this.homeBlocked = blocked;
    this.surface = "home";
    this.homeStart = null;
    this.homeTotals = false;
    this.totalsOpen = false;
    this.skipCircuitChanges = false;
    this.labelOnly = false;
    this.labelReview = null;
    this.existingConfigurationChoice = null;
    this.calibrationPlan = null;
    this.search = "";
    this.selectedChannels.clear();
    this.focusHeading = true;
    if (!blocked) this.error = "";
    this.requestUpdate();
  }
  homeAction(action) {
    if (this.navigationBusy() || !this.selectedDeviceId) return;
    if (action === "retry") {
      void this.configureDevice(this.selectedDeviceId);
      return;
    }
    if (action === "choose") {
      this.returnToSetup();
      return;
    }
    if (this.homeBlocked || this.previousDraft && action !== "live") return;
    if (action === "live") {
      this.liveFromCircuits = false;
      this.surface = "live";
      this.focusHeading = true;
      this.requestUpdate();
      return;
    }
    const legacy = this.configurationMode === "legacy_editable";
    if (action === "calibrate") {
      if (legacy) this.existingConfigurationChoice = "calibrate_only";
      this.skipCircuitChanges = this.configurationMode !== "runtime_only" && this.hasCanonicalChanges();
      this.homeStart = "calibration-plan";
    } else if (legacy) this.homeStart = "legacy-review";
    else if (action === "configure-meter" || !this.meterProfileConfirmed) this.homeStart = "meter";
    else {
      this.homeTotals = this.totalsOpen = action === "totals";
      this.homeStart = "ct";
      this.board = 0;
    }
    this.navigate(this.homeStart);
  }
  renderHome() {
    const title = this.setup?.devices.find((item) => item.entry_id === this.selectedDeviceId)?.title;
    const edits = this.meterConfiguration && this.sourceMeterConfiguration ? this.editorState() : null;
    return b`<main class="meter-home">
      <div class="product-title">CircuitSetup Energy Meter Helper</div>
      <h1 id="step-heading" tabindex="-1">${title ?? "Energy meter"}</h1>
      ${this.error ? b`<div class="error-panel" role="alert" tabindex="-1">${this.error}</div>` : A}
      ${this.previousDraftNotice()}
      ${this.storageWarning ? b`<p class="warning-band">Tab storage is unavailable. Keep this panel open until you save your edits.</p>` : A}
      ${meterHome({
      overview: this.overview,
      mode: this.workflowContext().configurationMode,
      channels: this.topology?.ct_count,
      authority: this.homeHistory?.source_authority,
      meterEdits: edits?.meterCount ?? 0,
      nameEdits: edits?.labelCount ?? 0,
      busy: this.navigationBusy(),
      blocked: this.homeBlocked,
      stale: Boolean(this.previousDraft),
      devices: this.setup?.devices.length ?? 0
    }, (action) => this.homeAction(action))}
      <div class="sr-status" role="status">${this.announcement}</div>
    </main>`;
  }
  async returnAfterFinish(message) {
    const deviceId = this.overview && this.selectedDeviceId;
    this.pendingAction = "";
    this.selectDevice(null);
    this.navigate("setup");
    this.announcement = message;
    if (deviceId) await this.configureDevice(deviceId);
  }
  renderReadings() {
    const writable = this.configurationMode === "helper_managed" && !!this.meterConfiguration && this.meterProfileConfirmed && !this.previousDraft;
    const inventory = this.sourceMeterConfiguration?.meter ?? this.inventory;
    return b`<main class="meter-home">
      <div class="product-title">CircuitSetup Energy Meter Helper</div>
      <h1 id="step-heading" tabindex="-1">Live readings</h1>
      ${!writable ? b`<p class="info-band">Read only. Naming circuits requires a confirmed, editable configuration.</p>` : A}
      <csem-live-readings .snapshot=${this.readings.snapshot} .inventory=${inventory}
        .ctCount=${this.topology.ct_count} .writable=${writable} .error=${this.readings.error}
        @retry-readings=${() => {
      this.readings.stop();
      this.requestUpdate();
    }}
        @back=${() => this.liveFromCircuits ? this.navigate("ct") : this.showHome()}
        @confirm-circuits=${(event) => {
      if (!writable || !this.readings.snapshot?.connected || this.readings.error) return;
      const { channels, name } = event.detail;
      if (!name.trim() || !channels.length || channels.length > 2 || new Set(channels).size !== channels.length || channels.some((ct) => !this.drafts.has(ct))) return;
      this.labelOnly = false;
      channels.forEach((ct, i4) => this.updateDraft(ct, { name: name.trim() + (channels.length === 2 ? ` L${i4 + 1}` : "") }));
      if (!this.liveFromCircuits) this.homeStart = "ct";
      this.navigate("ct");
      void this.focusChannel(channels[0]);
      this.announcement = "Names added to the meter draft. Review before saving.";
    }}></csem-live-readings>
    </main>`;
  }
  async loadTopology() {
    if (!this.api || !this.selectedDeviceId) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const generation = ++this.operationGeneration;
    let fallback = "Topology evidence could not be loaded.";
    await this.run(async () => {
      const result = await api.getTopology(deviceId);
      if (!this.ownsOperation(generation, api, deviceId)) return;
      this.showTopologyResult(result);
      if (!this.selectedConfigurationAvailable()) {
        this.configurationMode = "runtime_only";
      } else {
        fallback = "Meter settings could not be loaded.";
        const configuration = await api.getMeterConfiguration(deviceId);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.setMeterConfiguration(configuration);
      }
      await this.loadOverview(api, deviceId, generation);
      if (!this.ownsOperation(generation, api, deviceId)) return;
      fallback = "Saved work could not be loaded.";
      await this.restoreActiveWork(api, deviceId, generation);
    }, () => fallback, () => this.ownsOperation(generation, api, deviceId));
    if (!this.ownsOperation(generation, api, deviceId) || !this.error) return;
    if (!this.overview) await this.loadOverview(api, deviceId, generation);
    if (this.ownsOperation(generation, api, deviceId) && this.overview && !this.session && !this.transaction) {
      this.showHome(true);
    }
  }
  async restoreActiveWork(api, deviceId, generation) {
    if (!this.topology) return;
    const active = await api.getActiveWork(deviceId, this.topology);
    if (!this.ownsOperation(generation, api, deviceId)) return;
    this.session = active.session?.state === "cancelled" ? null : active.session;
    this.calibrationPlan = this.session?.calibration_plan ?? null;
    this.transaction = active.transaction;
    this.safetyAcknowledged = this.session?.safety_acknowledged ?? false;
    this.calibrationHandoff = this.transaction?.purpose === "save_calibration";
    this.transactionPurpose = this.transaction?.purpose ?? null;
    if (this.transactionPurpose === "install_configuration" && this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === null) this.existingConfigurationChoice = "manage_with_helper";
    this.restartResult = active.verified_calibration;
    if (this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === null && (this.session || this.calibrationHandoff || this.restartResult)) this.existingConfigurationChoice = "calibrate_only";
    const canOpenHome = this.overview && this.journeyOrigin === "existing_meter" && !this.error && !topologyMismatch(this.topology);
    if (!this.transaction && !this.session && !this.restartResult) {
      this.restoreDraft();
      if (canOpenHome) {
        this.showHome(!this.overview.connected);
        return;
      }
      if (!this.error && !topologyMismatch(this.topology)) {
        if (this.configurationMode === "runtime_only") this.navigate("calibration-plan");
        else if (this.meterConfiguration) this.navigate(this.configurationMode === "legacy_editable" ? "legacy-review" : "meter");
      }
      return;
    }
    if (!this.transaction || ["previewed", "verified", "rolled_back", "failed"].includes(this.transaction.state)) {
      await this.refreshOffsetRecovery(api, generation, true);
      if (!this.ownsOperation(generation, api, deviceId)) return;
      if (this.transaction?.state === "verified" && this.transaction.purpose.startsWith("offset_")) {
        this.transaction = null;
        this.transactionPurpose = null;
      }
    }
    if (canOpenHome && (!this.transaction || ["verified", "rolled_back"].includes(this.transaction.state)) && (!this.session || this.session.state === "verified" && !this.session.has_pending_calibration && !this.session.gain_recovery) && !this.offsetRecoveryPending() && !(this.session && this.restartResult?.source_handoff_available) && !(this.restartResult?.source_handoff_firmware_installed && this.restartResult.source_authority !== "configuration")) {
      this.homeHistory = this.restartResult;
      this.restartResult = null;
      this.session = null;
      this.transaction = null;
      this.transactionPurpose = null;
      this.calibrationHandoff = false;
      this.restoreDraft();
      this.showHome(!this.overview.connected);
      return;
    }
    this.receiveGainSession(this.session, true);
    this.navigate(resumeWorkflowRoute(this.workflowContext()));
    if (this.transaction) await this.subscribeTransaction(this.connectionGeneration);
    if (this.session) await this.subscribeSession(this.connectionGeneration);
  }
  async loadInventory() {
    if (!this.api || !this.selectedDeviceId || this.pendingAction) return;
    this.pendingAction = "inventory";
    this.requestUpdate();
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const generation = ++this.operationGeneration;
    try {
      await this.run(async () => {
        if (!this.meterConfiguration) {
          const configuration = await api.getMeterConfiguration(deviceId);
          if (!this.ownsOperation(generation, api, deviceId)) return;
          this.setMeterConfiguration(configuration);
        }
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.initializeInventory(this.meterConfiguration);
        this.navigate(this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === null ? "legacy-review" : "meter");
      }, "Meter settings could not be loaded.", () => this.ownsOperation(generation, api, deviceId));
    } finally {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async backFromBuild() {
    if (!canLeaveTransaction(this.transaction, true)) return;
    if (!this.api || !this.selectedDeviceId || this.pendingAction) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const current = this.transaction;
    const calibrationPreparation2 = current !== null && this.isCalibrationPreparationTransaction(current);
    const appliedInstallRetry = current?.purpose === "install_configuration" && current.state === "install_confirmation_required" && current.evidence.some((code) => ["upload_outcome_unknown", "reconnect_unavailable", "entity_mismatch", "sensor_count_mismatch", "meter_communication_failed", "persistence_failed", "source_changed"].includes(code));
    const terminalInstallFailure = current?.purpose === "install_configuration" && current.state === "failed" && !current.rollback_available && current.evidence.some((code) => ["persistence_failed", "upload_failed", "identity_mismatch", "topology_mismatch"].includes(code));
    if (current?.purpose.startsWith("offset_")) {
      if (!["previewed", "rolled_back", "failed"].includes(current.state)) {
        this.fail(new Error(), "This review has already advanced. Complete or roll back this transaction first.");
        return;
      }
      const generation2 = ++this.operationGeneration;
      this.pendingAction = "review-back";
      this.requestUpdate();
      await this.run(async () => {
        if (current.state === "previewed") await api.abandonCtConfig(deviceId, current.transaction_id, current.source_sha256);
        if (!this.ownsOperation(generation2, api, deviceId)) return;
        this.clearSubscription("transaction");
        this.transaction = null;
        this.transactionPurpose = null;
        await this.refreshOffsetRecovery(api, generation2);
        if (!this.ownsOperation(generation2, api, deviceId)) return;
        this.offsetBackupAcknowledged = false;
        this.navigate(current.purpose === "offset_preparation" ? "offset" : "save-calibration");
      }, "The review could not be cancelled. Recovery and captured values are retained.", () => this.ownsOperation(generation2, api, deviceId));
      this.pendingAction = "";
      this.requestUpdate();
      return;
    }
    if (current && !["previewed", "rolled_back"].includes(current.state) && !appliedInstallRetry && !terminalInstallFailure) {
      this.fail(new Error(), "This review has already advanced. Roll it back before changing the configuration.");
      return;
    }
    const correction = this.reviewCorrection ?? (this.meterConfiguration ? {
      sourceSha256: this.meterConfiguration.source_sha256,
      configuration: {
        ...this.meterConfiguration.configuration,
        multi_reference_preparation_acknowledged: false
      },
      drafts: new Map(this.drafts),
      packageOptions: {
        power_quality: [...this.packageOptions.power_quality],
        status_fields: [...this.packageOptions.status_fields]
      },
      packageOptionsTouched: this.packageOptionsTouched,
      meterFrequencyTouched: this.meterFrequencyTouched,
      meterNominalVoltageTouched: new Set(this.meterNominalVoltageTouched)
    } : null);
    if (!appliedInstallRetry && !terminalInstallFailure && !this.calibrationHandoff && !calibrationPreparation2 && !correction) {
      this.fail(new Error(), "The edited configuration is unavailable. Return to setup and reload the meter.");
      return;
    }
    this.pendingAction = "review-back";
    this.error = "";
    this.requestUpdate();
    const generation = ++this.operationGeneration;
    let abandoned = current === null || current?.state === "rolled_back";
    try {
      if (current?.state === "previewed" || appliedInstallRetry) {
        await api.abandonCtConfig(deviceId, current.transaction_id, current.source_sha256);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.clearSubscription("transaction");
        this.transaction = null;
        abandoned = true;
      } else if (current?.state === "rolled_back" || terminalInstallFailure) {
        this.clearSubscription("transaction");
        this.transaction = null;
        abandoned = true;
      }
      if (calibrationPreparation2) {
        this.clearSubscription("session");
        this.session = null;
        this.reviewCorrection = null;
        this.navigate("setup");
        this.announcement = "Calibration preparation review cancelled. Start a new calibration session to try again.";
        return;
      }
      if (this.calibrationHandoff) {
        this.calibrationHandoff = false;
        this.navigate("restart");
        return;
      }
      this.reviewCorrection = correction;
      const fresh = await api.getMeterConfiguration(deviceId);
      if (!this.ownsOperation(generation, api, deviceId)) return;
      if (appliedInstallRetry || terminalInstallFailure) {
        this.packageOptionsTouched = false;
        this.meterFrequencyTouched = false;
        this.meterNominalVoltageTouched = /* @__PURE__ */ new Set();
        this.setMeterConfiguration(fresh);
        this.showInventory(this.meterConfiguration);
        this.reviewCorrection = null;
        this.announcement = current?.evidence.includes("persistence_failed") ? current.progress.includes("device_verified") ? "Installed configuration was reloaded." : "Configuration was reloaded." : "Review cancelled. Live saved configuration was reloaded.";
        return;
      }
      if (fresh.source_sha256 !== correction.sourceSha256) {
        this.packageOptionsTouched = false;
        this.meterFrequencyTouched = false;
        this.meterNominalVoltageTouched = /* @__PURE__ */ new Set();
        this.setMeterConfiguration(fresh);
        this.showInventory(this.meterConfiguration);
        this.reviewCorrection = null;
        this.error = "The meter source changed while this review was open. Preserved drafts were not restored to avoid overwriting external edits; review the live configuration and reapply changes.";
        this.announcement = this.error;
        return;
      }
      this.setMeterConfiguration(fresh);
      const restoredConfiguration = {
        ...correction.configuration,
        multi_reference_preparation_acknowledged: false
      };
      this.packageOptions = {
        power_quality: [...correction.packageOptions.power_quality],
        status_fields: [...correction.packageOptions.status_fields]
      };
      this.packageOptionsTouched = correction.packageOptionsTouched;
      this.meterFrequencyTouched = correction.meterFrequencyTouched;
      this.meterNominalVoltageTouched = new Set(correction.meterNominalVoltageTouched);
      this.updateCircuitConfiguration(restoredConfiguration);
      this.meterSettingsDraft = {
        ...restoredConfiguration.meter,
        authoritative: fresh.capabilities.configuration_authoritative,
        warnings: fresh.warnings
      };
      this.multiReferencePreparationAcknowledged = false;
      this.canonicalConfigurationChanged = true;
      this.showInventory(this.meterConfiguration);
      this.drafts = new Map(correction.drafts);
      this.reviewCorrection = null;
      this.announcement = "Review cancelled. Live meter data was reloaded and your edits were preserved.";
    } catch (error) {
      if (!this.ownsOperation(generation, api, deviceId)) return;
      if (abandoned) this.reviewCorrection = correction;
      this.fail(error, abandoned ? "The review was cancelled, but fresh meter data could not be loaded. Retry Back to preserve your edits." : "The review could not be cancelled. Retry Back before editing the configuration.");
    } finally {
      if (this.ownsOperation(generation, api, deviceId)) {
        this.pendingAction = "";
        this.requestUpdate();
      }
    }
  }
  setMeterConfiguration(configuration) {
    window.clearTimeout(this.totalGraphTimer);
    this.sourceMeterConfiguration = this.selectedDeviceId && configuration.capabilities.configuration_authoritative ? { deviceId: this.selectedDeviceId, meter: structuredClone(configuration) } : null;
    this.configurationMode = configurationModeFor({
      journeyOrigin: this.journeyOrigin,
      semanticSource: configuration.capabilities.semantic_source,
      runtimeOnly: !configuration.capabilities.configuration_authoritative
    });
    this.legacyCircuitSemanticsConfirmed = false;
    this.meterProfileConfirmed = this.journeyOrigin === "existing_meter" && this.configurationMode === "helper_managed";
    const normalized = { ...configuration, configuration: {
      ...configuration.configuration,
      multi_reference_preparation_acknowledged: false
    } };
    const importedMeter = normalized.configuration.meter;
    const fixedVoltage = profileNominalVoltage(importedMeter.electrical_system);
    const voltageMismatch = fixedVoltage !== null && importedMeter.voltage_references.some((reference) => reference.nominal_voltage_v !== fixedVoltage);
    const existingReadOnly = this.journeyOrigin === "existing_meter";
    const resolvedMeter = voltageMismatch ? { ...importedMeter, voltage_references: importedMeter.voltage_references.map((reference) => ({ ...reference, nominal_voltage_v: fixedVoltage })) } : importedMeter;
    const seeded = { ...normalized, configuration: { ...normalized.configuration, meter: resolvedMeter } };
    this.verifiedMeterConfiguration = existingReadOnly && this.configurationMode === "helper_managed" && configuration.capabilities.configuration_authoritative ? configuration : null;
    this.sourcePackageOptions = {
      power_quality: [...normalized.configuration.power_quality],
      status_fields: [...normalized.configuration.status_fields]
    };
    const editable = this.configurationMode === "legacy_editable" ? normalized : seeded;
    this.meterConfiguration = this.packageOptionsTouched ? {
      ...editable,
      configuration: { ...editable.configuration, ...this.packageOptions }
    } : editable;
    this.totalGraphPreview = null;
    this.totalGraphState = "ready";
    this.issuedAutomaticSettings = [...this.meterConfiguration.configuration.automatic_totals];
    this.acceptedAutomaticInputs = this.automaticCandidateInputs();
    if (!this.packageOptionsTouched) this.packageOptions = {
      power_quality: [...normalized.configuration.power_quality],
      status_fields: [...normalized.configuration.status_fields]
    };
    this.canonicalConfigurationChanged = this.packageOptionsTouched || this.configurationMode !== "legacy_editable" && resolvedMeter !== importedMeter;
    this.meterSettingsDraft = {
      ...this.meterConfiguration.configuration.meter,
      authoritative: configuration.capabilities.configuration_authoritative,
      warnings: configuration.warnings
    };
    this.multiReferencePreparationAcknowledged = false;
    this.meterFrequencyTouched = false;
    this.meterNominalVoltageTouched = /* @__PURE__ */ new Set();
    this.initializeInventory(this.meterConfiguration);
    this.originalDrafts = new Map(this.drafts);
    if (JSON.stringify(this.meterConfiguration.configuration) !== JSON.stringify(configuration.configuration)) {
      this.totalGraphState = "pending";
      void this.refreshTotalGraph(this.meterConfiguration.configuration);
    }
  }
  chooseExistingConfiguration(choice) {
    this.existingConfigurationChoice = choice;
    this.canonicalConfigurationChanged = false;
    this.configurationInstalled = false;
    if (choice === "manage_with_helper") this.navigate("meter");
    else if (choice === "calibrate_only") {
      this.labelOnly = false;
      this.navigate("calibration-plan");
    }
  }
  calibrationDraftChanges() {
    return this.existingConfigurationChoice === "calibrate_only" || !this.inventory || this.labelOnly ? [] : changesFromDrafts(this.inventory, this.drafts);
  }
  setMeterProfile(electricalSystem) {
    if (!this.meterSettingsDraft) return;
    this.meterProfileConfirmed = false;
    const defaults = electricalSystem === "split_phase_120_240" ? { frequency: 60, voltage: 120 } : electricalSystem === "single_phase_230" ? { frequency: 50, voltage: 230 } : null;
    this.meterSettingsDraft = {
      ...this.meterSettingsDraft,
      electrical_system: electricalSystem,
      ...defaults && !this.meterFrequencyTouched ? { line_frequency_hz: defaults.frequency } : {},
      ...defaults ? { voltage_references: this.meterSettingsDraft.voltage_references.map((reference) => ({ ...reference, nominal_voltage_v: defaults.voltage })) } : {}
    };
    this.updateMeterSettings(this.meterSettingsDraft);
    this.requestUpdate();
  }
  setMeterFrequency(lineFrequencyHz) {
    if (!this.meterSettingsDraft) return;
    this.meterProfileConfirmed = false;
    this.meterFrequencyTouched = true;
    this.meterSettingsDraft = { ...this.meterSettingsDraft, line_frequency_hz: lineFrequencyHz };
    this.updateMeterSettings(this.meterSettingsDraft);
    this.requestUpdate();
  }
  setMeterNominalVoltage(referenceId, nominalVoltage) {
    if (!this.meterSettingsDraft) return;
    this.meterProfileConfirmed = false;
    this.meterNominalVoltageTouched = new Set(this.meterNominalVoltageTouched).add(referenceId);
    this.meterSettingsDraft = { ...this.meterSettingsDraft, voltage_references: this.meterSettingsDraft.voltage_references.map((reference) => reference.reference_id === referenceId ? { ...reference, nominal_voltage_v: nominalVoltage } : reference) };
    this.updateMeterSettings(this.meterSettingsDraft);
    this.requestUpdate();
  }
  async continueFromMeterSettings() {
    if (!this.api || !this.selectedDeviceId || !this.meterSettingsDraft || this.pendingAction || !this.meterProfileConfirmed) return;
    this.pendingAction = "inventory";
    this.requestUpdate();
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const generation = this.operationGeneration;
    try {
      await this.run(async () => {
        this.updateCircuitConfiguration({
          ...this.meterConfiguration.configuration,
          meter: meterSettings(this.meterSettingsDraft),
          multi_reference_preparation_acknowledged: this.multiReferencePreparationAcknowledged
        }, false);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.showInventory(this.meterConfiguration);
      }, "CT inventory could not be loaded.", () => this.ownsOperation(generation, api, deviceId));
    } finally {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async recoverCtInventory(api, deviceId, generation, drafts) {
    const inventory = await api.getCtInventory(deviceId);
    if (!this.ownsOperation(generation, api, deviceId)) return;
    this.clearSubscription("transaction");
    this.transaction = null;
    this.showInventory(inventory);
    this.drafts = new Map(Array.from(this.drafts, ([channel, fresh]) => [channel, drafts.get(channel) ?? fresh]));
    this.announcement = "Live CT data reloaded. Review the preserved changes again.";
  }
  storageKey() {
    return draftKey(this.hass?.user?.id, this.panel?.config.entry_id, this.selectedDeviceId);
  }
  labelChanges() {
    return Array.from(this.labelEdits, ([channel, name]) => ({ channel, name: name.trim() }));
  }
  visibleDrafts() {
    if (!this.labelOnly) return this.drafts;
    return new Map(Array.from(this.drafts, ([channel, draft]) => [channel, {
      ...draft,
      name: this.labelEdits.get(channel) ?? this.savedLabels.get(channel) ?? this.originalDrafts.get(channel)?.name ?? this.inventory.channels[channel - 1].name
    }]));
  }
  editorState() {
    const initial = this.sourceMeterConfiguration?.meter.configuration;
    const current = this.meterConfiguration.configuration;
    const changed = current.channels.filter((ct, i4) => JSON.stringify(ct) !== JSON.stringify(initial?.channels[i4])).map((ct) => ct.channel);
    const other = ["meter", "power_quality", "status_fields", "default_totals", "automatic_totals", "aggregates", "totals_change_intent"].filter((key) => JSON.stringify(current[key]) !== JSON.stringify(initial?.[key]));
    return {
      search: this.search,
      selected: [...this.selectedChannels],
      dirtyChannels: this.labelOnly ? [...this.labelEdits.keys()] : changed,
      meterCount: changed.length + other.length,
      labelCount: this.labelEdits.size,
      hasEdits: !!(changed.length || other.length || this.labelEdits.size),
      showLive: Boolean(this.overview && !this.labelOnly && this.topology),
      validationState: this.labelOnly ? "ready" : this.totalGraphState === "invalid" ? "failed" : this.totalGraphState,
      validationError: this.graphError
    };
  }
  undoChannel(channel) {
    if (this.labelOnly) {
      this.labelEdits.delete(channel);
      this.saveDraft();
      this.requestUpdate();
      return;
    }
    const original = this.originalDrafts.get(channel);
    const saved = this.sourceMeterConfiguration?.meter.configuration.channels[channel - 1];
    const configuration = this.meterConfiguration?.configuration;
    if (!original || !saved || !configuration) return;
    this.drafts = new Map(this.drafts).set(channel, { ...original });
    this.updateCircuitConfiguration({ ...configuration, channels: configuration.channels.map((ct) => ct.channel === channel ? { ...saved, voltage_reference_id: ct.voltage_reference_id } : ct) });
  }
  discardEdits() {
    const source = this.sourceMeterConfiguration?.meter;
    if (!source) return;
    this.labelEdits.clear();
    this.selectedChannels.clear();
    this.search = "";
    this.packageOptionsTouched = false;
    this.setMeterConfiguration(structuredClone(source));
    this.saveDraft(true);
    this.announcement = "All local edits discarded.";
    this.requestUpdate();
  }
  applyBulk(channels, patch) {
    if (this.labelOnly || !this.inventory || !this.meterConfiguration || this.navigationBusy()) return;
    const configuration = this.meterConfiguration.configuration;
    if (patch.enabled === false) {
      const affected = configuration.aggregates.filter((total) => total.sources.some((source) => source.kind === "channel" && channels.includes(source.channel)));
      if (affected.length) {
        this.fail(null, `Remove selected CTs from ${affected.map((total) => total.name).join(", ")} before marking them unused.`);
        return;
      }
    }
    const next = applyBulkCircuitPatch(this.inventory, this.drafts, configuration, channels, patch);
    this.drafts = next.drafts;
    this.selectedChannels.clear();
    this.error = "";
    this.updateCircuitConfiguration(next.configuration);
  }
  async focusChannel(channel, field = "name") {
    this.board = Math.floor((channel - 1) / 6);
    this.search = "";
    this.totalsOpen = false;
    if (field !== "name") this.updateDraft(channel, { expanded: true });
    this.requestUpdate();
    await this.updateComplete;
    const input = this.shadowRoot?.querySelector(`[aria-label="CT${channel} ${field}"]`);
    const details = input?.closest("details");
    if (details) details.open = true;
    input?.focus();
    input?.scrollIntoView?.({ block: "center" });
  }
  changeSearch(value) {
    this.search = value;
    const term = value.trim().toLowerCase();
    if (term) {
      const match = [...this.visibleDrafts()].find(([channel, draft]) => `ct${channel}` === term || String(channel) === term || draft.name.toLowerCase().includes(term));
      if (match) this.board = Math.floor((match[0] - 1) / 6);
    }
    this.requestUpdate();
  }
  saveDraft(meterSaved = false) {
    const source = this.sourceMeterConfiguration?.meter;
    const key = this.storageKey();
    if (!source || !key || this.previousDraft || !this.meterConfiguration) return;
    const configuration = this.meterConfiguration.configuration;
    const edited = !meterSaved && this.canonicalConfigurationChanged && JSON.stringify(configuration) !== JSON.stringify(source.configuration);
    this.storageWarning = !writeDraft(key, {
      source: source.source_sha256,
      meter: edited ? configuration : null,
      labels: this.labelChanges()
    });
  }
  restoreDraft() {
    const source = this.sourceMeterConfiguration?.meter;
    if (!source || !this.meterConfiguration) return;
    const draft = readDraft(this.storageKey(), source);
    if (!draft) return;
    if ("previous" in draft) {
      this.previousDraft = draft;
      return;
    }
    this.labelEdits = new Map(draft.labels.map(({ channel, name }) => [channel, name]));
    if (draft.meter) {
      const configuration = draft.meter;
      this.packageOptions = { power_quality: configuration.power_quality, status_fields: configuration.status_fields };
      this.packageOptionsTouched = JSON.stringify(this.packageOptions) !== JSON.stringify(this.sourcePackageOptions);
      this.meterSettingsDraft = { ...configuration.meter, authoritative: true, warnings: source.warnings };
      if (JSON.stringify(configuration.meter) !== JSON.stringify(source.configuration.meter)) this.meterProfileConfirmed = false;
      this.updateCircuitConfiguration(configuration);
      this.initializeInventory(this.meterConfiguration);
    }
    this.announcement = "Unsaved edits restored for this meter.";
  }
  previousDraftNotice() {
    const draft = this.previousDraft;
    if (!draft) return A;
    return b`<aside class="warning-band" role="status">The saved configuration changed. Previous edits have not been applied.
      <details><summary>Review previous draft</summary>
        ${draft.previous ? b`<h3>${draft.previous.name}</h3>
          <ul>${draft.previous.channels.map((ct) => b`<li>CT${ct.channel} · ${ct.name} · ${ct.role} · ${ct.model_id}</li>`)}</ul>
          <details><summary>Settings and totals</summary><pre>${draft.previous.details}</pre></details>` : A}
        ${draft.labels.map((item) => b`<div>Home Assistant · CT${item.channel} · ${item.name}</div>`)}
      </details>
      <button class="secondary" data-action="discard-stale" @click=${() => {
      this.previousDraft = null;
      writeDraft(this.storageKey(), null);
      this.saveDraft();
      this.requestUpdate();
    }}>Discard previous draft</button></aside>`;
  }
  updateDraft(channel, patch) {
    if (this.step === "ct" && this.navigationBusy()) return;
    if (this.labelOnly) {
      if (patch.name === void 0) return;
      const original2 = this.savedLabels.get(channel) ?? this.originalDrafts.get(channel)?.name ?? this.inventory?.channels[channel - 1]?.name;
      if (patch.name === original2) this.labelEdits.delete(channel);
      else this.labelEdits.set(channel, patch.name);
      this.saveDraft();
      this.requestUpdate();
      return;
    }
    const current = this.drafts.get(channel);
    if (!current) return;
    const original = patch.preserveExistingGain && this.originalDrafts.get(channel);
    const draft = original ? { ...original, name: current.name, technicalExpanded: current.technicalExpanded ?? false, ...patch } : { ...current, ...patch };
    this.drafts = new Map(this.drafts).set(channel, draft);
    if (Object.keys(patch).every((key) => key === "expanded" || key === "technicalExpanded")) return this.requestUpdate();
    if (this.meterConfiguration && !this.labelOnly) {
      const saved = this.sourceMeterConfiguration?.meter.configuration.channels[channel - 1];
      this.updateCircuitConfiguration({
        ...this.meterConfiguration.configuration,
        channels: this.meterConfiguration.configuration.channels.map((item) => item.channel === channel ? draft.preserveExistingGain ? { ...saved ?? item, name: draft.name, enabled: item.enabled, role: item.role, voltage_reference_id: item.voltage_reference_id } : {
          ...item,
          name: draft.name,
          model_id: draft.modelId,
          reporting_multiplier: draft.multiplier,
          custom_gain_ct: draft.modelId === "custom" ? draft.customGainCt ?? null : null,
          custom_label: draft.modelId === "custom" ? draft.name.trim() || null : null,
          burden_output_acknowledged: draft.burdenAcknowledged
        } : item)
      }, true, patch.name !== void 0);
    }
    this.requestUpdate();
  }
  updateCircuitConfiguration(configuration, changed = true, debounce = false) {
    if (!this.meterConfiguration) return;
    const unchanged = JSON.stringify(configuration) === JSON.stringify(this.meterConfiguration.configuration);
    this.canonicalConfigurationChanged ||= changed;
    if (unchanged) {
      this.requestUpdate();
      return;
    }
    this.meterConfiguration = { ...this.meterConfiguration, configuration };
    this.saveDraft();
    this.graphError = "";
    this.totalGraphPreview = null;
    this.totalGraphState = "pending";
    window.clearTimeout(this.totalGraphTimer);
    if (debounce) {
      this.totalGraphTimer = window.setTimeout(() => void this.refreshTotalGraph(configuration), TOTAL_GRAPH_EDIT_DELAY_MS);
    } else void this.refreshTotalGraph(configuration);
    this.requestUpdate();
  }
  automaticCandidateInputs() {
    const meter = this.meterConfiguration;
    if (!this.api || !this.selectedDeviceId || !meter?.capabilities.configuration_authoritative) return null;
    const issuedIds = new Set(meter.totals.automatic_candidates.map((item) => item.aggregate_id));
    return JSON.stringify({
      connection: this.connectionGeneration,
      device: this.selectedDeviceId,
      plan: meter.plan_id,
      hash: meter.source_sha256,
      channels: meter.configuration.channels.map(({ channel, enabled, role, name }) => ({ channel, enabled, role, name })),
      collisions: meter.configuration.aggregates.map((item) => item.aggregate_id).filter((id2) => issuedIds.has(id2)).sort()
    });
  }
  automaticSourcesFresh() {
    return this.acceptedAutomaticInputs !== null && this.acceptedAutomaticInputs === this.automaticCandidateInputs();
  }
  hasCanonicalChanges() {
    const intent = this.meterConfiguration?.configuration.totals_change_intent;
    const source = this.sourceMeterConfiguration?.meter.configuration;
    const current = this.meterConfiguration?.configuration;
    const reverted = source && current && JSON.stringify({ ...source, multi_reference_preparation_acknowledged: false }) === JSON.stringify({ ...current, multi_reference_preparation_acknowledged: false });
    return Boolean(this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === "manage_with_helper" && !this.configurationInstalled || intent?.adopt_managed_totals || intent?.legacy_parent_decisions.length || this.existingConfigurationChoice !== "calibrate_only" && !this.labelOnly && this.canonicalConfigurationChanged && !reverted);
  }
  hasUnsupportedCalibrationChanges() {
    if (this.calibrationInventory || this.skipCircuitChanges && this.completedWithoutChanges) return false;
    const meter = this.meterConfiguration;
    if (!meter) return false;
    const intent = meter.configuration.totals_change_intent;
    if (intent?.adopt_managed_totals || intent?.legacy_parent_decisions.length) return true;
    const source = this.sourceMeterConfiguration?.meter;
    if (!source) return this.canonicalConfigurationChanged;
    const unsupported = (configuration) => ({
      meter: configuration.meter,
      channels: configuration.channels.map(({ channel, enabled, role, voltage_reference_id }) => ({ channel, enabled, role, voltage_reference_id })),
      default_totals: configuration.default_totals,
      automatic_totals: configuration.automatic_totals,
      aggregates: configuration.aggregates
    });
    return JSON.stringify(unsupported(meter.configuration)) !== JSON.stringify(unsupported(source.configuration));
  }
  totalsIntentNeedsResolution() {
    return this.hasCanonicalChanges() && (this.labelOnly || this.existingConfigurationChoice === "calibrate_only");
  }
  explainTotalsModeConflict() {
    this.fail(new Error(), "Pending totals choices are outside the selected calibration-only or labels-only mode. No configuration or calibration was changed. Explicitly discard the local choices, or return to configuration editing before reviewing them.");
  }
  explainCalibrationConfigurationConflict() {
    this.fail(new Error(), "Local configuration choices cannot be included in calibration-only saving. Keep your gains and either cancel this action or explicitly discard those local choices to continue calibration. Stored legacy proposals remain pending for a later totals review.");
  }
  discardUnsupportedCalibrationChanges() {
    const baseline = this.sourceMeterConfiguration;
    if (!baseline || baseline.deviceId !== this.selectedDeviceId || baseline.meter.source_sha256 !== this.meterConfiguration?.source_sha256) {
      this.fail(new Error(), "The source baseline no longer matches this meter. No choices or calibration were discarded. Reload the selected meter before reviewing local choices.");
      return;
    }
    if (!window.confirm("Discard uncommitted meter, circuit-role and totals choices to continue calibration? Calibration gains, CT names/models/multipliers and package choices are kept. Stored legacy proposals are not resolved.")) return;
    const source = structuredClone(baseline.meter.configuration);
    const current = this.meterConfiguration.configuration;
    this.canonicalConfigurationChanged = false;
    this.updateCircuitConfiguration({
      ...source,
      channels: source.channels.map((channel) => ({
        ...current.channels.find((item) => item.channel === channel.channel) ?? channel,
        enabled: channel.enabled,
        role: channel.role,
        voltage_reference_id: channel.voltage_reference_id
      })),
      power_quality: [...this.packageOptions.power_quality],
      status_fields: [...this.packageOptions.status_fields]
    }, false);
    this.meterSettingsDraft = { ...source.meter, authoritative: true, warnings: baseline.meter.warnings };
    this.error = "";
    this.announcement = "Unsupported local configuration choices discarded. Calibration gains, CT changes and package choices were kept; stored legacy proposals remain pending.";
  }
  async reloadConfigurationPlan(api, deviceId, meter, current) {
    const fresh = await api.getMeterConfiguration(deviceId);
    if (!current()) return false;
    if (!fresh.capabilities.configuration_authoritative) throw new Error("Fresh configuration is not authoritative");
    if (fresh.source_sha256 === meter.source_sha256) {
      this.meterConfiguration = { ...meter, plan_id: fresh.plan_id };
      if (this.sourceMeterConfiguration?.deviceId === deviceId) this.sourceMeterConfiguration = { deviceId, meter: fresh };
      this.issuedAutomaticSettings = [...fresh.configuration.automatic_totals];
      return true;
    }
    const labels = this.labelChanges();
    this.previousDraft = quarantineDraft({ source: meter.source_sha256, meter: meter.configuration, labels });
    this.labelEdits.clear();
    this.packageOptionsTouched = false;
    this.setMeterConfiguration(fresh);
    if (this.step === "ct") this.showInventory(fresh);
    this.announcement = "The saved configuration changed. Review your previous draft before continuing.";
    this.requestUpdate();
    return false;
  }
  async refreshTotalGraph(configuration, retry = true) {
    if (!this.api || !this.selectedDeviceId || !this.meterConfiguration?.capabilities.configuration_authoritative || this.configurationMode === "runtime_only") {
      this.totalGraphState = "invalid";
      return;
    }
    if (this.meterConfiguration.configuration !== configuration) return;
    if (configuration.automatic_totals.some((item) => item.name !== void 0 && !item.name.trim())) {
      this.graphError = "Enter a name for the suggested total.";
      this.totalGraphPreview = null;
      this.totalGraphState = "invalid";
      this.requestUpdate();
      return;
    }
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const generation = this.operationGeneration;
    const meter = this.meterConfiguration;
    const settings = new Map(this.issuedAutomaticSettings.map((item) => [item.candidate_id, item]));
    configuration.automatic_totals.forEach((item) => settings.set(item.candidate_id, item));
    this.issuedAutomaticSettings = [...settings.values()];
    const current = () => this.ownsOperation(generation, api, deviceId) && this.meterConfiguration?.configuration === configuration && this.meterConfiguration.plan_id === meter.plan_id && this.meterConfiguration.source_sha256 === meter.source_sha256;
    try {
      const preview = await api.previewTotalGraph(
        deviceId,
        meter.plan_id,
        meter.source_sha256,
        { ...configuration, automatic_totals: this.issuedAutomaticSettings }
      );
      if (!current()) return;
      const automatic = preview.automatic_totals.map((item) => {
        const previous = settings.get(item.candidate.candidate_id);
        return {
          candidate_id: item.candidate.candidate_id,
          enabled: item.enabled,
          outputs: item.outputs,
          ...previous?.name !== void 0 ? { name: item.candidate.name } : {}
        };
      });
      automatic.forEach((item) => settings.set(item.candidate_id, item));
      this.issuedAutomaticSettings = [...settings.values()];
      this.meterConfiguration = {
        ...meter,
        configuration: { ...configuration, automatic_totals: automatic },
        totals: {
          ...meter.totals,
          automatic_candidates: preview.automatic_candidates,
          automatic_totals: preview.automatic_totals,
          stale_automatic_total_settings: preview.stale_automatic_total_settings
        },
        configuration_impact: preview.configuration_impact
      };
      this.totalGraphPreview = preview;
      this.totalGraphState = "ready";
      if (["source_owned_totals", "generated_total_id_conflict"].some((code) => this.error === this.safeErrorMessage({ code }, ""))) this.error = "";
      this.acceptedAutomaticInputs = this.automaticCandidateInputs();
    } catch (error) {
      if (!current()) return;
      if (retry && error.code === "stale_handle") {
        try {
          if (await this.reloadConfigurationPlan(api, deviceId, meter, current)) {
            return this.refreshTotalGraph(configuration, false);
          }
          return;
        } catch (reloadError) {
          if (!current()) return;
          error = reloadError;
        }
      }
      this.totalGraphPreview = null;
      this.totalGraphState = "invalid";
      this.graphError = this.safeErrorMessage(error, "Could not check totals. Check circuit names, models and total sources, then retry.");
      if (["source_owned_totals", "generated_total_id_conflict"].includes(error.code ?? "")) this.fail(error, this.safeErrorMessage(error, ""));
    }
    this.requestUpdate();
  }
  setPackageOptions(options) {
    const packageOptions2 = {
      power_quality: [...options.power_quality],
      status_fields: [...options.status_fields]
    };
    this.packageOptionsTouched = true;
    this.packageOptions = packageOptions2;
    if (this.meterConfiguration) this.updateCircuitConfiguration({
      ...this.meterConfiguration.configuration,
      ...packageOptions2
    });
    else this.requestUpdate();
  }
  updateMeterSettings(draft) {
    this.meterSettingsDraft = draft;
    this.multiReferencePreparationAcknowledged = false;
    if (this.meterConfiguration) {
      const referenceByGroup = new Map(draft.voltage_references.flatMap((reference) => reference.group_keys.map((group) => [group, reference.reference_id])));
      this.updateCircuitConfiguration({
        ...this.meterConfiguration.configuration,
        meter: meterSettings(draft),
        channels: this.meterConfiguration.configuration.channels.map((channel) => {
          const address = this.meterConfiguration.channels.find((item) => item.channel === channel.channel)?.address;
          const group = address ? `${address.board_index === 0 ? "main" : `addon${address.board_index}`}_${address.group_index + 1}` : `${channel.channel <= 6 ? "main" : `addon${Math.floor((channel.channel - 1) / 6)}`}_${Math.floor((channel.channel - 1) % 6 / 3) + 1}`;
          return { ...channel, voltage_reference_id: referenceByGroup.get(group) ?? channel.voltage_reference_id };
        }),
        multi_reference_preparation_acknowledged: false
      });
    }
  }
  disableCircuit(channel) {
    if (!this.meterConfiguration) return;
    const configuration = this.meterConfiguration.configuration;
    const removedIds = /* @__PURE__ */ new Set();
    const changedIds = new Set(configuration.aggregates.filter((aggregate) => aggregate.sources.some((source) => source.kind === "channel" && source.channel === channel)).map((aggregate) => aggregate.aggregate_id));
    let aggregates = configuration.aggregates.map((aggregate) => ({
      ...aggregate,
      sources: aggregate.sources.filter((source) => source.kind !== "channel" || source.channel !== channel)
    }));
    let removed;
    do {
      removed = false;
      aggregates = aggregates.filter((aggregate) => {
        const needed = aggregate.measurement_method === "two_ct_sum" ? 2 : aggregate.measurement_method === "direct" ? void 0 : 1;
        if (changedIds.has(aggregate.aggregate_id) && (!aggregate.sources.length || needed !== void 0 && aggregate.sources.length !== needed)) {
          removedIds.add(aggregate.aggregate_id);
          removed = true;
          return false;
        }
        return true;
      }).map((aggregate) => {
        const sources = aggregate.sources.filter((source) => source.kind !== "aggregate" || !removedIds.has(source.aggregate_id));
        if (sources.length !== aggregate.sources.length) changedIds.add(aggregate.aggregate_id);
        return { ...aggregate, sources };
      });
    } while (removed);
    const affected = configuration.aggregates.filter((aggregate) => removedIds.has(aggregate.aggregate_id) || aggregate.sources.some((source) => source.kind === "channel" && source.channel === channel || source.kind === "aggregate" && removedIds.has(source.aggregate_id)));
    if (affected.length && !window.confirm(`Marking CT${channel} unused changes ${affected.map((aggregate) => aggregate.name).join(", ")}${removedIds.size ? " and deletes totals with invalid sources. Removing their outputs may affect Home Assistant dashboards, automations, or Energy settings after installation" : ""}. Continue?`)) {
      this.requestUpdate();
      return;
    }
    this.updateCircuitConfiguration({
      ...configuration,
      aggregates,
      channels: configuration.channels.map((item) => item.channel === channel ? { ...item, enabled: false, role: "unused" } : item)
    });
  }
  hasPackageChanges() {
    return Boolean(this.sourcePackageOptions && ["power_quality", "status_fields"].some((feature) => this.packageOptions[feature].some((enabled, board) => enabled !== this.sourcePackageOptions?.[feature][board])));
  }
  async reviewChanges() {
    if (!this.api || !this.inventory || !this.selectedDeviceId) return;
    let changes = changesFromDrafts(this.inventory, this.drafts);
    if (!changes.length && !this.hasPackageChanges()) {
      return this.fail(new Error(), "Select at least one configuration change before review.");
    }
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const inventory = this.inventory;
    const generation = ++this.operationGeneration;
    this.clearSubscription("transaction");
    this.transaction = null;
    this.transactionPurpose = "install_configuration";
    if (this.labelOnly && changes.length) {
      const labels = changes.filter((change) => change.name !== this.inventory.channels.find((item) => item.channel === change.channel)?.name).map(({ channel, name }) => ({ channel, name }));
      if (!labels.length || changes.some((change) => {
        const current = this.inventory.channels.find((item) => item.channel === change.channel);
        return !current || change.model_id !== (current.selected_model_id ?? "") || (change.reporting_multiplier ?? 1) !== current.reporting_multiplier;
      })) {
        return this.fail(new Error(), "Home Assistant label mode only permits display-name edits.");
      }
      await this.run(
        async () => {
          await api.setHaLabels(deviceId, inventory.plan_id, inventory.source_sha256, labels);
          this.announcement = "Home Assistant labels saved.";
        },
        "Home Assistant labels could not be saved.",
        () => this.ownsOperation(generation, api, deviceId)
      );
      if (this.error) return;
      if (!this.hasPackageChanges()) {
        this.navigate("calibration-plan");
        return;
      }
      changes = [];
    }
    await this.run(
      async () => {
        let transaction2;
        try {
          const liveInventory = await api.getCtInventory(deviceId);
          if (!this.ownsOperation(generation, api, deviceId)) return;
          transaction2 = await api.previewCtConfig(
            deviceId,
            liveInventory.plan_id,
            liveInventory.source_sha256,
            changes,
            this.sourcePackageOptions ? this.packageOptions : void 0
          );
        } catch (error) {
          if (error.code !== "stale_confirmation") throw error;
          await this.recoverCtInventory(api, deviceId, generation, this.drafts);
          return;
        }
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.transaction = transaction2;
        this.navigate("install-configuration");
        await this.subscribeTransaction(this.connectionGeneration);
      },
      "The configuration preview is stale. Reload the CT inventory and review again.",
      () => this.ownsOperation(generation, api, deviceId)
    );
  }
  async subscribeTransaction(generation) {
    if (!this.api || !this.transaction || !this.selectedDeviceId) return;
    const api = this.api;
    this.clearSubscription("transaction");
    const scope = this.transactionSubscriptionScope;
    const deviceId = this.selectedDeviceId;
    const transactionId = this.transaction.transaction_id;
    const sourceSha256 = this.transaction.source_sha256;
    await this.ownSubscription(
      api.subscribeConfigTransaction(
        deviceId,
        transactionId,
        sourceSha256,
        (status) => {
          if (this.owns(generation, api) && scope === this.transactionSubscriptionScope && this.selectedDeviceId === deviceId && this.transaction?.transaction_id === transactionId && this.transaction.source_sha256 === sourceSha256 && status.transaction_id === transactionId && status.source_sha256 === sourceSha256) {
            this.transaction = status;
            this.requestUpdate();
          }
        }
      ),
      generation,
      api,
      () => scope === this.transactionSubscriptionScope && this.selectedDeviceId === deviceId && this.transaction?.transaction_id === transactionId && this.transaction.source_sha256 === sourceSha256,
      (unsubscribe) => {
        this.transactionUnsub = unsubscribe;
      }
    );
  }
  async reviewLabels(replace = false) {
    const api = this.api, deviceId = this.selectedDeviceId, meter = this.meterConfiguration;
    if (!api || !deviceId || !meter || this.navigationBusy()) return;
    const request = {
      device_id: deviceId,
      plan_id: meter.plan_id,
      source_sha256: meter.source_sha256,
      changes: this.labelChanges(),
      replace_custom_names: replace
    };
    const generation = ++this.operationGeneration;
    const current = () => this.ownsOperation(generation, api, deviceId);
    this.pendingAction = "session";
    this.requestUpdate();
    await this.run(async () => {
      const preview = await api.previewHaLabels(request);
      if (!current()) return;
      this.labelReview = { request, preview, results: null };
      this.focusHeading = true;
    }, "Could not verify these names. Check the meter connection and review the names again.", current);
    if (!current()) return;
    if (this.error) this.labelReview = null;
    this.pendingAction = "";
    this.requestUpdate();
  }
  async applyLabels() {
    const review = this.labelReview, api = this.api, deviceId = this.selectedDeviceId;
    if (!api || !deviceId || !review || this.navigationBusy() || review.results) return;
    const generation = ++this.operationGeneration;
    const current = () => this.ownsOperation(generation, api, deviceId);
    this.pendingAction = "labels";
    this.requestUpdate();
    await this.run(async () => {
      const results = await api.applyHaLabels(review.request, review.preview);
      if (!current()) return;
      review.results = results;
      for (const { channel, name } of review.request.changes) {
        const saved = results.filter((row) => row.channel === channel && row.state === "updated");
        if (saved.some((row) => row.metric === "amps")) this.savedLabels.set(channel, name);
        if (saved.length && !results.some((row) => row.channel === channel && row.state === "failed")) {
          this.labelEdits.delete(channel);
        }
      }
      this.saveDraft();
      this.focusHeading = true;
    }, "Could not confirm the saved names. Review the current sensor names before retrying.", current);
    if (!current()) return;
    if (this.error) this.labelReview = null;
    this.pendingAction = "";
    this.requestUpdate();
  }
  async continueFromCt() {
    this.skipCircuitChanges = false;
    if (!this.api || !this.inventory || !this.selectedDeviceId || this.pendingAction || this.previousDraft) return;
    if (!this.labelOnly && this.meterConfiguration && this.totalGraphState !== "ready") return;
    if (!this.labelOnly && this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === "manage_with_helper" && !this.legacyCircuitSemanticsConfirmed) {
      return this.fail(new Error(), "Confirm that you reviewed used and unused channels and circuit roles before continuing.");
    }
    if (!this.labelOnly && this.meterConfiguration && this.hasCanonicalChanges()) return this.previewCanonicalConfiguration();
    const labels = this.labelChanges();
    if (this.labelOnly && labels.length) {
      if (this.meterConfiguration) return this.reviewLabels();
      const api = this.api;
      const deviceId = this.selectedDeviceId;
      const inventory = this.inventory;
      const generation = ++this.operationGeneration;
      this.pendingAction = "session";
      this.requestUpdate();
      await this.run(async () => {
        await api.setHaLabels(deviceId, inventory.plan_id, inventory.source_sha256, labels);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        labels.forEach(({ channel, name }) => this.savedLabels.set(channel, name));
        this.labelEdits.clear();
        this.saveDraft();
        this.announcement = "Home Assistant labels saved.";
      }, "Home Assistant labels could not be saved.", () => this.ownsOperation(generation, api, deviceId));
      this.pendingAction = "";
      if (this.error) return;
    }
    if (!this.labelOnly && this.meterConfiguration && this.hasCanonicalChanges()) return this.previewCanonicalConfiguration();
    this.skipCircuitChanges = this.labelOnly && !!this.meterConfiguration && (this.canonicalConfigurationChanged || this.hasCanonicalChanges());
    this.navigate("calibration-plan");
  }
  async previewCanonicalConfiguration() {
    if (!this.api || !this.inventory || !this.selectedDeviceId || !this.meterConfiguration) return;
    if (this.totalsIntentNeedsResolution()) {
      this.explainTotalsModeConflict();
      return;
    }
    const configuration = this.meterConfiguration.configuration;
    const missingModel = configuration.channels.find((channel) => !channel.model_id.trim() || this.drafts.has(channel.channel) && !this.drafts.get(channel.channel).preserveExistingGain && !this.drafts.get(channel.channel).modelId.trim());
    if (missingModel) return this.fail(new Error(), `Choose a CT model for CT${missingModel.channel} before review, or keep its existing gain.`);
    if (!circuitConfigurationIsValid(configuration, this.inventory.channels.length)) return this.fail(new Error(), "Complete the circuit and aggregate assignments before review.");
    this.pendingAction = "session";
    this.transactionPurpose = "install_configuration";
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const meter = this.meterConfiguration;
    const generation = ++this.operationGeneration;
    this.requestUpdate();
    await this.run(async () => {
      let transaction2;
      try {
        transaction2 = await api.previewMeterConfiguration(deviceId, meter.plan_id, meter.source_sha256, configuration);
      } catch (error) {
        if (error.code !== "stale_handle") throw error;
        if (await this.reloadConfigurationPlan(api, deviceId, meter, () => this.ownsOperation(generation, api, deviceId))) {
          this.totalGraphState = "pending";
          await this.refreshTotalGraph(configuration, false);
          this.announcement = "Live configuration reloaded. Review the preserved draft again.";
        }
        return;
      }
      if (!this.ownsOperation(generation, api, deviceId)) return;
      this.transaction = transaction2;
      this.navigate("install-configuration");
      await this.subscribeTransaction(this.connectionGeneration);
    }, "Circuit configuration could not be reviewed.", () => this.ownsOperation(generation, api, deviceId));
    if (this.ownsOperation(generation, api, deviceId)) {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async reviewCalibrationHandoff() {
    if (!this.api || !this.session || !this.restartResult?.source_handoff_available || this.pendingAction) return;
    if (this.hasUnsupportedCalibrationChanges()) {
      this.explainCalibrationConfigurationConflict();
      return;
    }
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const verificationId = this.restartResult.verification_id;
    const generation = ++this.operationGeneration;
    this.clearSubscription("transaction");
    this.transaction = null;
    this.transactionPurpose = "save_calibration";
    this.pendingAction = "calibration-handoff";
    this.requestUpdate();
    try {
      await this.run(
        async () => {
          const changes = this.calibrationInventory ? [] : this.calibrationDraftChanges();
          const transaction2 = await api.previewCalibratedGains(
            sessionId,
            verificationId,
            changes,
            !this.calibrationInventory && this.sourcePackageOptions ? this.packageOptions : void 0
          );
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId || this.restartResult?.verification_id !== verificationId) return;
          this.calibrationHandoff = true;
          this.transaction = transaction2;
          this.navigate("save-calibration");
          await this.subscribeTransaction(this.connectionGeneration);
        },
        "Calibration gains could not be prepared for YAML review.",
        () => this.ownsOperation(generation, api, deviceId)
      );
    } finally {
      if (this.pendingAction === "calibration-handoff") {
        this.pendingAction = "";
        this.requestUpdate();
      }
    }
  }
  async clearCalibrationHandoff() {
    const restart2 = this.restartResult;
    if (!this.api || !this.session || !this.topology || !restart2?.source_handoff_firmware_installed || !restart2.source_handoff_transaction_id) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    if (this.navigationBusy()) return;
    const generation = ++this.operationGeneration;
    this.pendingAction = "clear-calibration";
    this.requestUpdate();
    await this.run(
      async () => {
        const result = await api.clearCalibrationFlash(
          sessionId,
          restart2.verification_id,
          restart2.source_handoff_transaction_id,
          this.topology
        );
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        this.restartResult = result;
        this.announcement = "Calibration was saved to YAML, installed, verified, and cleared from flash.";
        this.navigate("summary");
      },
      "Firmware is installed, but flash clearing could not be verified. Retry clearing saved flash values.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    if (this.pendingAction === "clear-calibration") this.pendingAction = "";
    this.requestUpdate();
  }
  async transactionAction(action) {
    if (!this.api || !this.transaction || !this.selectedDeviceId || this.pendingAction) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const current = this.transaction;
    const generation = ++this.operationGeneration;
    this.pendingAction = action;
    this.requestUpdate();
    await this.run(
      async () => {
        const args = [deviceId, current.transaction_id, current.source_sha256];
        let transaction2;
        try {
          transaction2 = action === "apply" ? await api.applyCtConfig(...args) : action === "compile" ? await api.compileCtConfig(...args) : action === "install" ? await api.installCtConfig(...args) : await api.rollbackCtConfig(...args);
        } catch (error) {
          if (error.code !== "stale_confirmation") throw error;
          await this.recoverCtInventory(api, deviceId, generation, this.drafts);
          return;
        }
        if (!this.ownsOperation(generation, api, deviceId) || this.transaction?.transaction_id !== current.transaction_id || this.transaction.source_sha256 !== current.source_sha256) return;
        this.transaction = transaction2;
        this.announcement = `Configuration ${this.transaction.state}.`;
        if (action === "install" && transaction2.state === "verified" && this.isCalibrationPreparationTransaction(transaction2)) {
          const topology2 = await api.getTopology(deviceId);
          if (!this.ownsOperation(generation, api, deviceId)) return;
          this.showTopologyResult(topology2);
        }
        const unchangedConfirmed = action === "apply" && transaction2.purpose === "install_configuration" && transaction2.state === "verified" && !transaction2.progress.includes("device_verified");
        if (action === "apply" && (transaction2.state === "validated" || unchangedConfirmed) && this.sourcePackageOptions) {
          this.sourcePackageOptions = {
            power_quality: [...this.packageOptions.power_quality],
            status_fields: [...this.packageOptions.status_fields]
          };
        } else if (action === "rollback" && transaction2.state === "rolled_back" && this.sourcePackageOptions) {
          const restored = {
            power_quality: [...this.sourcePackageOptions.power_quality],
            status_fields: [...this.sourcePackageOptions.status_fields]
          };
          for (const change of transaction2.changes) {
            const match = /^package\.(main|addon([1-6]))\.(power_quality|status_fields)$/.exec(change.key);
            if (!match || !["enabled", "disabled"].includes(change.old_value ?? "")) continue;
            const board = match[1] === "main" ? 0 : Number(match[2]);
            const feature = match[3];
            restored[feature][board] = change.old_value === "enabled";
          }
          this.sourcePackageOptions = restored;
        }
        if (action === "install" && transaction2.state === "verified" && transaction2.purpose.startsWith("offset_")) {
          this.clearSubscription("transaction");
          this.offsetAcknowledged = [false, false];
          this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
          this.offsetBackupAcknowledged = false;
          this.offsetRetryConfirmed = false;
          await this.refreshOffsetRecovery(api, generation, true);
          if (!this.ownsOperation(generation, api, deviceId)) return;
          this.transaction = null;
          this.transactionPurpose = null;
          this.navigate(transaction2.purpose === "offset_preparation" ? "offset" : "save-calibration");
          this.announcement = transaction2.purpose === "offset_preparation" ? "Preparation installed. Acknowledge physical preparation again and check measured readiness before Run." : "Captured offsets installed. Confirm the installed configuration selection; register readback is not verified.";
        } else if (action === "install" && this.calibrationHandoff && transaction2.state === "verified" && this.session && this.topology && this.restartResult) {
          this.restartResult = {
            ...this.restartResult,
            source_handoff_available: false,
            source_handoff_transaction_id: transaction2.transaction_id,
            source_handoff_firmware_installed: true
          };
          const result = await api.clearCalibrationFlash(
            this.session.session_id,
            this.restartResult.verification_id,
            transaction2.transaction_id,
            this.topology
          );
          if (!this.ownsOperation(generation, api, deviceId)) return;
          this.restartResult = result;
          this.announcement = "Calibration was saved to YAML, installed, verified, and cleared from flash.";
          this.navigate("summary");
        } else if ((action === "install" || unchangedConfirmed) && transaction2.state === "verified") {
          this.configurationInstalled = action === "install";
          this.verifiedMeterConfiguration = null;
          this.saveDraft(true);
          this.sourceMeterConfiguration = null;
          this.acceptInstalledDrafts();
          this.canonicalConfigurationChanged = false;
          if (transaction2.full_meter_configuration_verified && this.meterConfiguration) {
            const meter = this.meterConfiguration;
            const decisions = meter.configuration.totals_change_intent?.legacy_parent_decisions ?? [];
            const links = meter.totals.migration.legacy_parent_links.filter((link) => !decisions.some((decision) => decision.child_id === link.child_id && decision.proposed_parent_id === link.proposed_parent_id));
            this.meterConfiguration = {
              ...meter,
              configuration: { ...meter.configuration, totals_change_intent: { adopt_managed_totals: false, legacy_parent_decisions: [] } },
              totals: { ...meter.totals, migration: { ...meter.totals.migration, legacy_parent_links: links, parent_review_required: links.length > 0 } }
            };
          }
          this.announcement = unchangedConfirmed ? "Unchanged configuration confirmed and Helper settings saved. Continue to calibration." : "Configuration changes were installed and verified. Continue to safety and calibration.";
          if (this.meterConfiguration?.capabilities.configuration_authoritative && (transaction2.full_meter_configuration_verified || unchangedConfirmed)) {
            await this.refreshInstalledConfiguration();
          }
        }
      },
      action === "rollback" ? "Rollback could not be completed. The failed configuration remains active; retry Rollback or reload before navigating." : action === "install" && this.calibrationHandoff ? "Firmware is installed, but flash clearing could not be verified. Retry clearing saved flash values." : "This confirmation is stale. Reload the CT inventory before making another change.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    if (this.pendingAction === action) this.pendingAction = "";
    this.requestUpdate();
  }
  async refreshInstalledConfiguration() {
    if (!this.api || !this.selectedDeviceId || this.transaction?.state !== "verified" || !this.transaction.full_meter_configuration_verified && !(this.transaction.redacted_diff === "" && this.transaction.progress.includes("metadata_persisted")) || this.configurationMode === "runtime_only") return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const generation = this.operationGeneration;
    const transaction2 = this.transaction;
    const current = () => this.ownsOperation(generation, api, deviceId) && this.transaction?.state === "verified" && this.transaction.transaction_id === transaction2.transaction_id && this.transaction.source_sha256 === transaction2.source_sha256;
    this.totalGraphState = "pending";
    this.requestUpdate();
    try {
      const fresh = await api.getMeterConfiguration(deviceId);
      if (!current()) return;
      if (!fresh.capabilities.configuration_authoritative) throw new Error("Fresh configuration is not authoritative");
      this.packageOptionsTouched = false;
      this.setMeterConfiguration(fresh);
      this.saveDraft(true);
      this.verifiedMeterConfiguration = this.configurationInstalled ? fresh : null;
      this.canonicalConfigurationChanged = false;
      this.error = "";
      this.announcement = this.configurationInstalled ? "Installed configuration and totals inventory are verified." : "Unchanged configuration confirmed and Helper settings refreshed.";
    } catch {
      if (!current()) return;
      this.verifiedMeterConfiguration = null;
      this.totalGraphState = "invalid";
      this.error = this.configurationInstalled ? "Installed configuration is verified, but fresh totals inventory could not be loaded. Retry inventory refresh; do not reinstall." : "Helper settings were saved, but fresh totals inventory could not be loaded. Retry inventory refresh.";
    }
    this.requestUpdate();
  }
  async continueCalibrationPlan(plan = this.calibrationPlan) {
    if (!plan || this.navigationBusy()) return;
    if (this.session?.gain_recovery) {
      this.navigate(this.session.gain_recovery.target);
      return;
    }
    if (plan !== "keep_existing") {
      if (this.calibrationPreparation?.state === "available_to_prepare") await this.prepareCalibration();
      else await this.startSession(plan, this.skipCircuitChanges);
      return;
    }
    if (this.session?.has_pending_calibration || this.offsetRecoveryPending()) {
      this.completedWithoutChanges = false;
      this.navigate(this.offsetRecoveryPending() ? resumeWorkflowRoute(this.workflowContext()) : "restart");
      this.announcement = "Finish verifying or saving the retained calibration before completing.";
      return;
    }
    if (this.restartResult) {
      if (this.restartResult.source_authority === "saved_flash") this.keepCalibrationInFlash();
      else this.navigate("summary");
      return;
    }
    if (!this.skipCircuitChanges && this.hasCanonicalChanges()) {
      await this.previewCanonicalConfiguration();
      return;
    }
    if (this.session?.state === "cancelled") this.session = null;
    if (this.session && ["safety_required", "preflight_failed"].includes(this.session.state)) {
      await this.cancelSession(null);
      if (this.error) return;
      this.session = null;
    }
    if (this.session && this.session.state !== "verified") {
      if (!this.api) return;
      const api = this.api, deviceId = this.selectedDeviceId, sessionId = this.session.session_id;
      const generation = ++this.operationGeneration;
      this.pendingAction = "finish";
      this.requestUpdate();
      await this.run(async () => {
        const session2 = await api.completeCalibrationWithoutChanges(sessionId);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        if (session2.state !== "verified" || session2.has_pending_calibration !== false) throw new Error("Completion not verified");
        this.session = session2;
        this.completedWithoutChanges = true;
        this.navigate("summary");
      }, "Existing calibration could not be confirmed. Retained work remains available.", () => this.ownsOperation(generation, api, deviceId));
      if (this.pendingAction === "finish") this.pendingAction = "";
      this.requestUpdate();
      return;
    }
    this.completedWithoutChanges = true;
    this.navigate("summary");
  }
  async startSession(plan, skipCircuitChanges = false) {
    if (!this.api || !this.selectedDeviceId || this.sessionStarting || this.pendingAction) return;
    this.sessionStarting = true;
    this.pendingAction = "session";
    this.requestUpdate();
    try {
      const api = this.api;
      const deviceId = this.selectedDeviceId;
      const generation = ++this.operationGeneration;
      this.clearSubscription("session");
      this.session = null;
      this.resetCalibrationRun();
      await this.run(async () => {
        if (!this.topology) throw new Error("Topology is required before calibration");
        const active = await api.getActiveWork(deviceId, this.topology);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.session = active.session?.state === "cancelled" ? null : active.session;
        this.transaction = active.transaction;
        this.safetyAcknowledged = this.session?.safety_acknowledged ?? false;
        this.calibrationHandoff = this.transaction?.purpose === "save_calibration";
        this.transactionPurpose = this.transaction?.purpose ?? null;
        this.restartResult = active.verified_calibration;
        if (this.overview && this.restartResult?.verification_id === this.homeHistory?.verification_id && !(this.session && this.restartResult?.source_handoff_available)) this.restartResult = null;
        if (this.overview && this.transaction && ["verified", "rolled_back"].includes(this.transaction.state) && !this.restartResult?.source_handoff_available && !this.restartResult?.source_handoff_firmware_installed) {
          this.transaction = null;
          this.transactionPurpose = null;
          this.calibrationHandoff = false;
        }
        if (this.transaction) {
          this.navigate(resumeWorkflowRoute(this.workflowContext()));
          await this.subscribeTransaction(this.connectionGeneration);
          if (this.session) await this.subscribeSession(this.connectionGeneration);
          return;
        }
        if (skipCircuitChanges) {
          const saved = await api.getMeterConfiguration(deviceId);
          if (!this.ownsOperation(generation, api, deviceId)) return;
          this.calibrationInventory = saved;
          this.calibrationMeterSettings = {
            ...saved.configuration.meter,
            authoritative: saved.capabilities.configuration_authoritative,
            warnings: saved.warnings
          };
          this.topology = saved.topology;
        }
        if (this.session) {
          await this.refreshOffsetRecovery(api, generation, true);
          if (!this.ownsOperation(generation, api, deviceId)) return;
          if (this.overview && this.session.state === "verified" && !this.session.has_pending_calibration && !this.session.gain_recovery && !this.offsetRecoveryPending() && !this.restartResult) {
            await api.closeSession(this.session.session_id);
            if (!this.ownsOperation(generation, api, deviceId)) return;
            this.session = null;
          } else {
            this.receiveGainSession(this.session, true);
            this.navigate(resumeWorkflowRoute(this.workflowContext()));
            await this.subscribeSession(this.connectionGeneration);
            return;
          }
        }
        const session2 = await api.startSession(deviceId, plan);
        if (!this.ownsOperation(generation, api, deviceId) || session2.device_id !== deviceId) return;
        this.session = session2;
        this.calibrationPlan = session2.calibration_plan ?? plan;
        await this.refreshOffsetRecovery(api, generation, true);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.navigate(resumeWorkflowRoute(this.workflowContext()));
        await this.subscribeSession(this.connectionGeneration);
      }, "Calibration session could not be started.", () => this.ownsOperation(generation, api, deviceId));
    } finally {
      this.sessionStarting = false;
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async prepareCalibration() {
    if (!this.api || !this.selectedDeviceId || this.pendingAction) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const generation = ++this.operationGeneration;
    this.pendingAction = "prepare-calibration";
    this.clearSubscription("transaction");
    this.requestUpdate();
    await this.run(
      async () => {
        const transaction2 = await api.prepareCalibration(deviceId);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.clearSubscription("session");
        this.session = null;
        this.transaction = transaction2;
        this.navigate("install-configuration");
        await this.subscribeTransaction(this.connectionGeneration);
      },
      "Reviewed calibration controls could not be prepared. No firmware was changed.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    if (this.ownsOperation(generation, api, deviceId)) this.pendingAction = "";
    this.requestUpdate();
  }
  isCalibrationPreparationTransaction(transaction2) {
    return Boolean(transaction2?.changes.length && transaction2.changes.every((change) => /^(?:offset_calibration|gain_calibration|calibration\.(?:offset_calibration|gain_calibration)|package\.(?:main|addon[1-6])\.calibration)$/.test(change.key)));
  }
  async finishFlow(message) {
    if (this.offsetRecoveryPending()) {
      this.navigate("save-calibration");
      return;
    }
    if (this.hasUnsupportedCalibrationChanges()) {
      this.explainCalibrationConfigurationConflict();
      return;
    }
    if (this.pendingAction) return;
    if (!this.api) {
      this.fail(new Error(), "Calibration session could not be closed. Summary remains available; retry Finish.");
      return;
    }
    if (!this.session) return this.returnAfterFinish(message);
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    this.pendingAction = "finish";
    this.requestUpdate();
    await this.run(
      async () => {
        await api.closeSession(sessionId);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        await this.returnAfterFinish(message);
      },
      "Calibration session could not be closed. Summary remains available; retry Finish.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    if (this.ownsOperation(generation, api, deviceId)) {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async subscribeSession(generation) {
    if (!this.api || !this.session) return;
    const api = this.api;
    this.clearSubscription("session");
    const scope = this.sessionSubscriptionScope;
    const sessionId = this.session.session_id;
    const deviceId = this.session.device_id;
    await this.ownSubscription(
      api.subscribeSession(sessionId, (session2) => {
        if (this.owns(generation, api) && scope === this.sessionSubscriptionScope && this.session?.session_id === sessionId && this.session.device_id === deviceId && session2.session_id === sessionId && session2.device_id === deviceId) {
          this.receiveGainSession(session2);
          this.requestUpdate();
        }
      }),
      generation,
      api,
      () => scope === this.sessionSubscriptionScope && this.session?.session_id === sessionId && this.session.device_id === deviceId,
      (unsubscribe) => {
        this.sessionUnsub = unsubscribe;
      }
    );
  }
  async acknowledgeSafety() {
    if (!this.api || !this.session || this.pendingAction) return;
    this.pendingAction = "safety";
    this.requestUpdate();
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    await this.run(async () => {
      const session2 = await api.acknowledgeSafety(sessionId);
      if (!this.ownsOperation(generation, api, deviceId) || session2.session_id !== sessionId) return;
      this.session = session2;
      this.calibrationPlan = session2.calibration_plan ?? this.calibrationPlan;
      this.navigate(resumeWorkflowRoute(this.workflowContext()));
    }, "Safety acknowledgement could not be accepted.", () => this.ownsOperation(generation, api, deviceId));
    this.pendingAction = "";
    this.requestUpdate();
  }
  offsetKey(board = this.board, stage = this.offsetStage) {
    return `${board}:${stage}`;
  }
  stockOffsetMode() {
    return Boolean(this.offsetPreparation?.backup_available || this.offsetFinalization?.backup_available || this.configurationMode !== "runtime_only" && this.selectedConfigurationAvailable() && this.session?.offset_capability?.status === "available");
  }
  offsetRecoveryPending() {
    return Boolean((this.offsetPreparation?.backup_available || this.offsetFinalization?.backup_available) && !(this.offsetFinalization?.configuration_selected && this.offsetFinalization.action_ready && this.session?.has_pending_calibration === false));
  }
  async refreshOffsetRecovery(api, generation, restoreSelection = false) {
    if (!this.session || !this.stockOffsetMode()) return;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const preparation = await api.getOffsetPreparation(sessionId);
    const finalization = await api.getOffsetFinalization(sessionId);
    const session2 = await api.getSession(sessionId);
    if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId || session2.session_id !== sessionId || session2.device_id !== deviceId) return;
    this.offsetPreparation = preparation;
    this.offsetFinalization = finalization;
    this.receiveGainSession(session2, restoreSelection);
    if (restoreSelection && !session2.gain_recovery && finalization.board_index !== null && finalization.stage !== null) {
      this.board = finalization.board_index;
      this.offsetStage = finalization.stage;
    }
    const results = /* @__PURE__ */ new Map();
    for (let board = 0; board < (this.topology?.board_count ?? 0); ++board) for (const stage of [1, 2]) {
      const groups = board === 0 ? ["main_1", "main_2"] : [`addon${board}_1`, `addon${board}_2`];
      const tables = finalization.results.filter(([id2, family]) => family === stage && groups.includes(id2.replace("meter_main", "main_"))).map(([id2, , table]) => [id2.replace("meter_main", "main_"), table]);
      const unfinished = groups.filter((key) => !tables.some(([id2]) => id2 === key));
      if (tables.length) results.set(this.offsetKey(board, stage), {
        board_index: board,
        stage,
        state: unfinished.length ? "partial" : "captured_pending_configuration",
        expected_tables: tables,
        unfinished_group_keys: unfinished,
        retry_allowed: false,
        error: unfinished.length ? "Captured values retained; unfinished chips require a new reviewed preparation." : null
      });
    }
    this.offsetResultByTarget = results;
  }
  async reviewOffsetPreparation() {
    if (!this.api || !this.session || this.offsetBusy || this.pendingAction || !this.offsetBackupAcknowledged) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const board = this.board;
    const stage = this.offsetStage;
    const generation = ++this.operationGeneration;
    this.offsetBusy = true;
    this.requestUpdate();
    await this.run(
      async () => {
        const review = await api.previewOffsetPreparation(sessionId, board, stage, true);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        if (review.mode === "native") {
          this.clearSubscription("transaction");
          this.transaction = null;
          this.transactionPurpose = null;
          this.offsetPreparation = await api.getOffsetPreparation(sessionId);
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
          this.calibrationHandoff = false;
          this.offsetAcknowledged = [false, false];
          this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
          this.navigate("offset");
          this.announcement = "Native offset controls are ready. Check measured readiness before Run.";
          return;
        }
        this.transaction = review.transaction;
        this.transactionPurpose = review.transaction.purpose;
        this.calibrationHandoff = false;
        this.offsetAcknowledged = [false, false];
        this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
        this.navigate("install-configuration");
        await this.subscribeTransaction(this.connectionGeneration);
      },
      `${offsetBoardLabel(board)} Stage ${stage} preparation could not be reviewed. Check ESPHome Device Builder and the meter connection, then retry. Existing recovery data, if any, is retained.`,
      () => this.ownsOperation(generation, api, deviceId)
    );
    this.offsetBusy = false;
    this.requestUpdate();
  }
  async reviewOffsetFinalization() {
    if (!this.api || !this.session || this.pendingAction) return;
    if (this.hasUnsupportedCalibrationChanges()) {
      this.explainCalibrationConfigurationConflict();
      return;
    }
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    this.pendingAction = "offset-finalization";
    this.requestUpdate();
    await this.run(
      async () => {
        const review = await api.previewOffsetFinalization(
          sessionId,
          this.restartResult?.source_handoff_available ? this.restartResult.verification_id : void 0,
          this.calibrationInventory ? [] : this.calibrationDraftChanges(),
          !this.calibrationInventory && this.hasPackageChanges() ? this.packageOptions : void 0
        );
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        this.transaction = review.transaction;
        this.transactionPurpose = review.transaction.purpose;
        this.calibrationHandoff = false;
        this.navigate("save-calibration");
        await this.subscribeTransaction(this.connectionGeneration);
      },
      "Final review is unavailable. Both RMS and power tables must be known for each selected chip; verify pending gains first if needed. Unknown evidence is not zero. Captured values are retained.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    this.pendingAction = "";
    this.requestUpdate();
  }
  async reconcileOffsetFinalization() {
    if (!this.api || !this.session || !this.offsetFinalization?.operation_id || this.pendingAction) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const operationId = this.offsetFinalization.operation_id;
    const generation = ++this.operationGeneration;
    this.pendingAction = "offset-selection";
    this.requestUpdate();
    await this.run(
      async () => {
        try {
          await api.reconcileOffsetFinalization(sessionId, operationId);
        } finally {
          if (this.ownsOperation(generation, api, deviceId) && this.session?.session_id === sessionId) await this.refreshOffsetRecovery(api, generation);
        }
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        await this.refreshOffsetRecovery(api, generation);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        if (this.offsetRecoveryPending()) throw new Error("Pending groups remain");
        this.navigate("summary");
      },
      "Offset selection could not be confirmed or calibration groups remain pending. Retained values are not lost. Review the refreshed installation status before retrying.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    this.pendingAction = "";
    this.requestUpdate();
  }
  async beginOffsetCycle() {
    if (!this.api || !this.session || !this.offsetBackupAcknowledged || this.pendingAction) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    this.pendingAction = "offset-cycle";
    this.requestUpdate();
    await this.run(
      async () => {
        await api.beginOffsetCycle(sessionId, true);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        this.offsetAcknowledged = [false, false];
        this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
        this.offsetBackupAcknowledged = false;
        this.offsetRetryConfirmed = false;
        await this.refreshOffsetRecovery(api, generation, true);
        if (!this.ownsOperation(generation, api, deviceId)) return;
        this.navigate("offset");
      },
      "A new cycle could not be started. Confirm the current final installation and resolve pending work first; backups and results are retained.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    this.pendingAction = "";
    this.requestUpdate();
  }
  async checkOffsetReadiness() {
    if (!this.api || !this.session || this.offsetBusy || !this.offsetAcknowledged[this.offsetStage - 1]) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const board = this.board;
    const stage = this.offsetStage;
    const generation = ++this.operationGeneration;
    this.offsetBusy = true;
    this.requestUpdate();
    try {
      await this.run(
        async () => {
          const result = await api.checkOffsetReadiness(sessionId, board, stage);
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
          this.offsetReadinessByTarget = new Map(this.offsetReadinessByTarget).set(this.offsetKey(board, stage), result);
          this.announcement = result.ready ? `Board ${board + 1} Stage ${stage} measured readiness passed.` : `Board ${board + 1} Stage ${stage} measured readiness did not pass.`;
        },
        "Measured offset readiness could not be collected. Reconnect and inspect the meter.",
        () => this.ownsOperation(generation, api, deviceId)
      );
    } finally {
      this.offsetBusy = false;
      this.requestUpdate();
    }
  }
  async calibrateOffset() {
    if (!this.api || !this.session || this.offsetBusy || this.session.configured_offset_targets?.some(([board2, stage2]) => board2 === this.board && stage2 === this.offsetStage)) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const board = this.board;
    const stage = this.offsetStage;
    const key = this.offsetKey(board, stage);
    const prior = this.offsetResultByTarget.get(key);
    const stageState = this.session.offset_boards?.[board]?.stages[stage - 1]?.state;
    const retryRequired = Boolean(prior?.retry_allowed) || stageState === "partial" || stageState === "indeterminate";
    if (this.offsetAcknowledged[stage - 1] !== true || !this.offsetReadinessByTarget.get(key)?.ready || !this.stockOffsetMode() && retryRequired && !this.offsetRetryConfirmed) return;
    const generation = ++this.operationGeneration;
    this.offsetBusy = true;
    this.requestUpdate();
    try {
      await this.run(
        async () => {
          const prepared = this.offsetPreparation;
          if (this.stockOffsetMode() && (!prepared?.action_ready || !prepared.operation_id || prepared.stage !== stage || prepared.attempted.length || !prepared.targets.every((id2) => (board === 0 ? ["meter_main1", "meter_main2"] : [`addon${board}_1`, `addon${board}_2`]).includes(id2)))) return;
          const result = this.stockOffsetMode() ? await api.resumeOffsetCalibration(sessionId, prepared.operation_id, board, stage, true) : await api.calibrateOffset(sessionId, board, stage, true, retryRequired);
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
          this.offsetResultByTarget = new Map(this.offsetResultByTarget).set(key, result);
          const session2 = await api.getSession(sessionId);
          if (!this.ownsOperation(generation, api, deviceId) || session2.session_id !== sessionId || session2.device_id !== deviceId) return;
          this.session = session2;
          this.offsetAcknowledged = this.offsetAcknowledged.map((value, index) => index === stage - 1 ? false : value);
          this.offsetReadinessByTarget = new Map(this.offsetReadinessByTarget);
          this.offsetReadinessByTarget.delete(key);
          this.offsetRetryConfirmed = false;
          if (this.stockOffsetMode()) await this.refreshOffsetRecovery(api, generation);
          this.announcement = result.state === "applied_pending_restart_verification" ? `Board ${board + 1} Stage ${stage} saved; restart verification required.` : `Board ${board + 1} Stage ${stage} requires recovery before retry.`;
        },
        "Offset calibration did not complete. Reconnect and inspect before another attempt.",
        () => this.ownsOperation(generation, api, deviceId)
      );
    } finally {
      this.offsetBusy = false;
      this.requestUpdate();
    }
  }
  async skipOffset() {
    if (!this.api || !this.session || this.offsetBusy) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    this.offsetBusy = true;
    this.requestUpdate();
    try {
      await this.run(async () => {
        const session2 = await api.skipOffsetCalibration(sessionId);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        this.session = session2;
        this.announcement = "Offset calibration skipped; existing flash values were preserved.";
      }, "Offset calibration could not be skipped.", () => this.ownsOperation(generation, api, deviceId));
    } finally {
      this.offsetBusy = false;
      this.requestUpdate();
    }
  }
  continueOffset() {
    if (!this.session || this.offsetBusy) return;
    const finalized = this.session.offset_disposition === "completed" || this.session.offset_disposition === "skipped" || this.session.offset_disposition === "partial" && this.session.state === "applied_pending_restart_verification";
    if (finalized) {
      this.navigate("voltage");
      return;
    }
    if (this.session.offset_boards?.[this.board]?.stages[this.offsetStage - 1]?.state !== "completed") return;
    const boardCount = this.topology?.board_count ?? this.session.offset_boards?.length ?? 1;
    if (this.board + 1 < boardCount) this.board += 1;
    else if (this.offsetStage === 1) {
      this.offsetStage = 2;
      this.board = 0;
    } else {
      this.navigate("voltage");
      return;
    }
    this.offsetAcknowledged = this.offsetAcknowledged.map((value, index) => index === this.offsetStage - 1 ? false : value);
    this.offsetRetryConfirmed = false;
    this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
    this.focusHeading = true;
    this.requestUpdate();
  }
  async finishCurrent() {
    if (!this.session || this.session.gain_recovery || this.finishBusy) return;
    if (this.totalsIntentNeedsResolution()) {
      this.explainTotalsModeConflict();
      return;
    }
    if (this.offsetRecoveryPending()) {
      this.navigate("save-calibration");
      return;
    }
    if (this.session.has_pending_calibration) {
      this.navigate("restart");
      if (this.hasUnsupportedCalibrationChanges()) this.explainCalibrationConfigurationConflict();
      return;
    }
    if (!this.calibrationInventory && (this.calibrationDraftChanges().length || this.hasCanonicalChanges() || this.hasPackageChanges())) {
      await this.finishWithoutCalibration();
      return;
    }
    if (!this.api) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    this.finishBusy = true;
    this.requestUpdate();
    try {
      await this.run(async () => {
        const session2 = await api.completeCalibrationWithoutChanges(sessionId);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        if (session2.session_id !== sessionId || session2.state !== "verified" || session2.has_pending_calibration !== false) {
          throw new Error("No-change completion response is not authoritative");
        }
        this.session = session2;
        this.completedWithoutChanges = true;
        this.navigate("summary");
        this.announcement = "Completed without calibration changes; no restart was required.";
      }, "Calibration completion could not be confirmed.", () => this.ownsOperation(generation, api, deviceId));
    } finally {
      this.finishBusy = false;
      this.requestUpdate();
    }
  }
  async checkStability(target) {
    if (!this.api || !this.session || this.pendingAction === "session" || target === "voltage" && this.voltageBusy) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    const targetIds = target === "voltage" ? this.selectedVoltageReferences().map((item) => item.referenceId) : this.currentReferenceEntries().map((item) => String(item.channel));
    if (!targetIds.length || !this.gainTargetAllowed(target, targetIds)) return;
    this.pendingAction = "session";
    if (target === "voltage") this.voltageBusy = true;
    this.requestUpdate();
    try {
      await this.run(async () => {
        if (target === "voltage") {
          const updated = new Map(this.stabilityByTarget);
          for (const referenceId of targetIds) {
            const result = await api.checkStability(sessionId, "voltage", referenceId);
            if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
            updated.set(`voltage:${referenceId}`, result);
          }
          this.stabilityByTarget = updated;
          this.announcement = "Loaded voltage data for the selected reference.";
          return;
        }
        for (const [index, targetId] of targetIds.entries()) {
          const result = await api.checkStability(sessionId, target, targetId);
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
          this.stabilityByTarget = new Map(this.stabilityByTarget).set(`${target}:${targetId}`, result);
          if (index < targetIds.length - 1) this.requestUpdate();
        }
      }, "Stable samples could not be collected.", () => this.ownsOperation(generation, api, deviceId));
    } finally {
      if (target === "voltage") this.voltageBusy = false;
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async calibrate(target) {
    if (!this.api || !this.session || this.pendingAction === "session" || target === "voltage" && this.voltageBusy) return;
    const currentReferences = this.currentReferenceEntries();
    const voltageReferences = this.selectedVoltageReferences();
    const targetIds = target === "voltage" ? voltageReferences.map((item) => item.referenceId) : currentReferences.map((item) => String(item.channel));
    if (!this.gainTargetAllowed(target, targetIds)) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    this.pendingAction = "session";
    this.requestUpdate();
    const generation = ++this.operationGeneration;
    if (target === "current" && !currentReferences.length) {
      this.fail(new Error(), "Confirm the reporting multiplier before calibration.");
      this.pendingAction = "";
      return;
    }
    if (target === "voltage") {
      this.voltageBusy = true;
      this.requestUpdate();
    }
    try {
      await this.run(
        async () => {
          if (target === "voltage") {
            if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
            const updated2 = new Map(this.calibrationByTarget);
            if (!voltageReferences.length || voltageReferences.some(({ value }) => !Number.isFinite(value) || value < 1 || value > 600) || voltageReferences.some(({ referenceId }) => !this.stabilityByTarget.get(`voltage:${referenceId}`)?.stable)) {
              throw new Error("Voltage references must be valid and stable before calibration.");
            }
            for (const { referenceId, value } of voltageReferences) {
              const results = await api.calibrateVoltage(sessionId, referenceId, value, true);
              if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
              this.readings.tracker.markVoltageCompleted(results.map((result2) => result2.group_key), this.readings.snapshot);
              results.forEach((result2) => updated2.set(`voltage:${result2.group_key}`, result2));
              this.calibrationByTarget = new Map(updated2);
              this.requestUpdate();
              if (results.some((result2) => result2.state !== "applied_pending_restart_verification")) break;
            }
            const session22 = await api.getSession(sessionId);
            if (!this.ownsOperation(generation, api, deviceId) || session22.session_id !== sessionId || session22.device_id !== deviceId) return;
            this.receiveGainSession(session22, true);
            this.announcement = session22.gain_recovery ? "Review the voltage calibration result before continuing." : "Calibrated the selected voltage reference.";
            return;
          }
          const result = await api.calibrateCurrent(
            sessionId,
            currentReferences,
            true,
            this.calibrationInventory ? [] : this.calibrationDraftChanges().map((change) => ({
              channel: change.channel,
              reporting_multiplier: change.reporting_multiplier ?? 1
            }))
          );
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
          const updated = new Map(this.calibrationByTarget);
          currentReferences.forEach((item) => {
            this.readings.tracker.markCompleted(`current:${item.channel}`, this.readings.snapshot);
            updated.set(`current:${item.channel}`, result);
          });
          this.calibrationByTarget = updated;
          const session2 = await api.getSession(sessionId);
          if (!this.ownsOperation(generation, api, deviceId) || session2.session_id !== sessionId || session2.device_id !== deviceId) return;
          this.receiveGainSession(session2);
          this.announcement = `Current calibration iteration ${result.iteration} finished. Review the result before continuing.`;
        },
        "Calibration did not complete. Reconnect and inspect before another attempt.",
        () => this.ownsOperation(generation, api, deviceId)
      );
    } finally {
      if (target === "voltage") {
        this.voltageBusy = false;
        this.requestUpdate();
      }
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  keepCalibrationInFlash() {
    if (this.hasUnsupportedCalibrationChanges()) {
      this.explainCalibrationConfigurationConflict();
      return;
    }
    ++this.operationGeneration;
    if (this.pendingAction === "calibration-handoff") this.pendingAction = "";
    this.clearSubscription("transaction");
    if (this.transaction?.state !== "verified") this.transaction = null;
    this.handoffDeclined = true;
    this.announcement = "Calibration remains in meter flash. Installing firmware may replace it.";
    this.navigate("summary");
  }
  groupKey(index) {
    const board = Math.floor(index / 2);
    const group = index % 2 + 1;
    return board === 0 ? `main_${group}` : `addon${board}_${group}`;
  }
  voltageReferenceIds() {
    const recovery = this.session?.gain_recovery;
    if (recovery?.target === "voltage") return [recovery.target_id];
    const groups = this.voltageGroupKeys();
    const references = (this.calibrationMeterSettings ?? this.meterSettingsDraft)?.voltage_references.filter((reference) => reference.group_keys.some((key) => groups.includes(key))) ?? [];
    if (references.length) return references.map((reference) => reference.reference_id);
    return this.topology?.voltage_layout === "two_voltages" ? ["main", "secondary"] : ["main"];
  }
  selectedVoltageReferences() {
    return this.voltageReferenceIds().map((referenceId, index) => ({
      referenceId,
      value: this.voltageReferences instanceof Map ? this.voltageReferences.get(referenceId) ?? 0 : this.voltageReferences[index] ?? 0
    })).filter(({ referenceId, value }) => value !== 0 && !this.voltageReferenceComplete(referenceId));
  }
  voltageReferenceLabel(referenceId) {
    return (this.calibrationMeterSettings ?? this.meterSettingsDraft)?.voltage_references.find((reference) => reference.reference_id === referenceId)?.label ?? `${referenceId === "secondary" ? "Secondary" : "Main"} voltage (all boards)`;
  }
  calibrationProgress() {
    const volts = this.liveCalibration("voltage", true);
    const amps = this.liveCalibration("current", true);
    if (!volts || !amps) return void 0;
    return { ...amps, progress: [...volts.progress ?? [], ...amps.progress ?? []] };
  }
  liveCalibration(target, summary = false) {
    if (!this.overview || !this.topology) return void 0;
    const voltageReferences = (this.calibrationMeterSettings ?? this.meterSettingsDraft)?.voltage_references ?? this.voltageReferenceIds().map((reference_id) => ({
      reference_id,
      label: this.voltageReferenceLabel(reference_id),
      group_keys: this.referenceGroups(reference_id)
    }));
    const verified = /* @__PURE__ */ new Set();
    for (const [key, result] of this.calibrationByTarget) {
      const instance = result.gain_evidence?.instance_id;
      if (instance && this.restartResult?.groups.some((group) => group.instance_id === instance)) verified.add(key);
    }
    const visual = buildCalibrationVisual({
      target,
      snapshot: this.readings.snapshot,
      ctCount: this.topology.ct_count,
      tracker: this.readings.tracker,
      results: this.calibrationByTarget,
      stability: this.stabilityByTarget,
      currentReferences: this.currentReferences,
      voltageReferences,
      voltageValues: this.voltageReferences,
      verified
    });
    if (summary) {
      const finished = this.step === "summary";
      const skipped = target === "current" ? this.currentSkipped : this.voltageSkipped;
      const progress = visual.progress.map((item) => {
        if (item.state !== "remaining" || !finished) return item;
        if (skipped) return { ...item, state: "skipped" };
        return { ...item, state: "unchanged" };
      });
      return { ...visual, measurements: [], progress };
    }
    const start = Math.floor((this.channel - 1) / 3) * 3;
    return { ...visual, measurements: target === "current" ? visual.measurements.slice(start, start + 3) : visual.measurements.filter((_2, index) => this.voltageReferenceIds().includes(voltageReferences[index].reference_id)) };
  }
  referenceGroups(referenceId) {
    return (this.calibrationMeterSettings ?? this.meterSettingsDraft)?.voltage_references.find((reference) => reference.reference_id === referenceId)?.group_keys ?? Array.from({ length: this.topology?.group_count ?? 2 }, (_2, index) => this.groupKey(index)).filter((_2, index) => this.topology?.voltage_layout !== "two_voltages" || index % 2 === (referenceId === "secondary" ? 1 : 0));
  }
  voltageReferenceComplete(referenceId) {
    const groups = this.referenceGroups(referenceId);
    return groups.every((group) => this.calibrationByTarget.get(`voltage:${group}`)?.state === "applied_pending_restart_verification");
  }
  voltageGroupKeys() {
    if (!this.topology) return [this.groupKey(this.group)];
    return [this.groupKey(this.board * 2), this.groupKey(this.board * 2 + 1)];
  }
  disabledCalibrationChannels() {
    const source = this.sourceMeterConfiguration;
    const meter = this.calibrationInventory ?? (source && source.deviceId === this.selectedDeviceId ? source.meter : null);
    if (!meter?.capabilities.configuration_authoritative) return /* @__PURE__ */ new Set();
    return new Set(meter.configuration.channels.filter((channel) => !channel.enabled).map((channel) => channel.channel));
  }
  currentReferenceEntries() {
    const first = Math.floor((this.channel - 1) / 3) * 3 + 1;
    const recovery = this.session?.gain_recovery;
    const channels = recovery?.target === "current" ? recovery.results[0].changed_channels : Array.from({ length: 3 }, (_2, index) => first + index);
    const disabled = this.disabledCalibrationChannels();
    return channels.flatMap((channel) => {
      if (disabled.has(channel)) return [];
      const reference = this.currentReferences.get(channel);
      const multiplier = this.calibrationInventory ? this.calibrationInventory.channels[channel - 1]?.reporting_multiplier : this.drafts.get(channel)?.multiplier ?? this.inventory?.channels[channel - 1]?.reporting_multiplier ?? this.reportingMultiplier;
      return reference && reference > 0 && multiplier != null ? [{ channel, reference, reporting_multiplier: multiplier }] : [];
    });
  }
  async restart() {
    if (!this.api || !this.session || this.session.gain_recovery || !this.topology || this.restartBusy) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const topology2 = this.topology;
    const generation = ++this.operationGeneration;
    this.restartResult = null;
    this.restartBusy = true;
    this.announcement = "Restarting the meter and verifying restored calibration values.";
    this.requestUpdate();
    try {
      await this.run(
        async () => {
          let result;
          try {
            result = this.offsetRecoveryPending() ? await api.restartAndVerifyGains(sessionId, topology2) : await api.restartAndVerify(sessionId, topology2);
          } catch (error) {
            if (this.ownsOperation(generation, api, deviceId) && this.session?.session_id === sessionId && this.topology === topology2) {
              this.restartResult = null;
              this.session = { ...this.session, state: "restart_failed" };
            }
            throw error;
          }
          if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId || this.topology !== topology2) return;
          this.restartResult = result;
          this.completedWithoutChanges = false;
          this.session = { ...this.session, state: this.offsetRecoveryPending() ? "gains_verified_offsets_pending" : "verified" };
        },
        "Restart verification failed; review recovery evidence before rollback.",
        () => this.ownsOperation(generation, api, deviceId)
      );
    } finally {
      this.restartBusy = false;
      this.requestUpdate();
    }
    const restartResult = this.restartResult;
    if (this.offsetRecoveryPending() && restartResult) {
      this.navigate("save-calibration");
    } else if (restartResult?.source_handoff_available) {
      this.navigate("save-calibration");
    } else if (restartResult) {
      this.navigate("summary");
    }
  }
  async cancelSession(destination = "safety") {
    if (!this.api || !this.session) return;
    if (this.session.state === "cancelled") {
      if (destination) this.navigate(destination);
      return;
    }
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    const action = this.pendingAction;
    if (!action) this.pendingAction = "cancel-session";
    this.requestUpdate();
    await this.run(async () => {
      const cancelled = await api.cancelSession(sessionId);
      if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
      const installed = this.configurationInstalled;
      this.clearSubscription("session");
      this.session = cancelled;
      this.restartResult = null;
      if (destination === "setup") this.selectDevice(null);
      if (destination) this.navigate(destination);
      this.announcement = destination === "setup" ? installed ? "Calibration closed. Installed configuration is unchanged. Choose another meter." : "Calibration closed. Choose another meter." : destination === "ct" ? "Calibration session closed. Review CT names and types before continuing." : "Calibration session cancelled; cleanup completed without restart verification.";
    }, "The session cleanup could not be confirmed.", () => this.ownsOperation(generation, api, deviceId));
    if (!action && this.pendingAction === "cancel-session") this.pendingAction = "";
    this.requestUpdate();
  }
  async finishWithoutCalibration() {
    if (this.pendingAction) return;
    if (this.totalsIntentNeedsResolution()) {
      this.explainTotalsModeConflict();
      return;
    }
    this.pendingAction = "finish";
    this.requestUpdate();
    const changes = this.calibrationDraftChanges();
    try {
      await this.cancelSession(null);
      if (this.error) return;
      if (this.meterConfiguration && this.hasCanonicalChanges()) await this.previewCanonicalConfiguration();
      else if (changes.length || this.hasPackageChanges()) await this.reviewChanges();
      else {
        this.selectDevice(null);
        this.pendingAction = "";
        this.navigate("setup");
        this.announcement = "No changes were made. Select another device to configure.";
      }
    } finally {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  async reconnectSession() {
    if (!this.api || !this.session || this.navigationBusy()) return;
    const api = this.api;
    const deviceId = this.selectedDeviceId;
    const sessionId = this.session.session_id;
    const generation = ++this.operationGeneration;
    this.pendingAction = "reconnect";
    this.requestUpdate();
    await this.run(
      async () => {
        const session2 = this.step === "offset" ? await api.reconnectSession(sessionId, this.board, this.offsetStage) : await api.reconnectSession(sessionId);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        this.receiveGainSession(session2, true);
        this.offsetAcknowledged = [false, false];
        this.offsetReadinessByTarget = /* @__PURE__ */ new Map();
        await this.refreshOffsetRecovery(api, generation, true);
        if (!this.ownsOperation(generation, api, deviceId) || this.session?.session_id !== sessionId) return;
        if (this.session.gain_recovery) {
          this.stabilityByTarget = /* @__PURE__ */ new Map();
          this.navigate(this.session.gain_recovery.target);
        }
        this.announcement = `Session reconnected with state ${this.session.state}.`;
      },
      "Session reconnection failed. Retry only after checking the meter connection.",
      () => this.ownsOperation(generation, api, deviceId)
    );
    if (this.ownsOperation(generation, api, deviceId)) {
      this.pendingAction = "";
      this.requestUpdate();
    }
  }
  receiveGainSession(session2, restoreSelection = false) {
    const previous = this.session?.gain_recovery;
    this.session = session2;
    const recovery = session2?.gain_recovery;
    if (!recovery && !(previous && recovery === null)) return;
    const updated = new Map(this.calibrationByTarget);
    const keys = (target, result) => target === "voltage" ? [`voltage:${result.group_key}`] : result.changed_channels.map((channel) => `current:${channel}`);
    if (previous) for (const result of previous.results) for (const key of keys(previous.target, result)) {
      if (updated.get(key)?.state !== "applied_pending_restart_verification") updated.delete(key);
    }
    if (recovery) for (const result of recovery.results) for (const key of keys(recovery.target, result)) updated.set(key, result);
    this.calibrationByTarget = updated;
    if (!recovery || !restoreSelection && previous?.target === recovery.target && previous.target_id === recovery.target_id) return;
    if (recovery.target === "current") this.channel = Number(recovery.target_id);
    else {
      const failed = recovery.results.find((result) => result.state !== "applied_pending_restart_verification");
      if (failed) this.board = Math.floor((failed.changed_channels[0] - 1) / 6);
    }
  }
  gainTargetAllowed(target, targetIds) {
    const recovery = this.session?.gain_recovery;
    if (!recovery) return true;
    if (recovery.target !== target || recovery.results.some((result) => result.state !== "applied_pending_restart_verification" && !result.retry_allowed)) return false;
    const expected = target === "voltage" ? [recovery.target_id] : recovery.results[0].changed_channels.map(String);
    return targetIds.length === expected.length && targetIds.every((id2, index) => id2 === expected[index]);
  }
  resultFor(target) {
    const currentIds = this.currentReferenceEntries().map((item) => String(item.channel));
    const first = Math.floor((this.channel - 1) / 3) * 3 + 1;
    const targetIds = target === "voltage" ? this.voltageGroupKeys() : currentIds.length ? currentIds : Array.from({ length: 3 }, (_2, index) => String(first + index));
    for (const targetId of [...targetIds].reverse()) {
      const result = this.calibrationByTarget.get(`${target}:${targetId}`);
      if (result) return result;
    }
    return null;
  }
  voltageResultsForBoard() {
    return this.voltageGroupKeys().flatMap((targetId) => {
      const result = this.calibrationByTarget.get(`voltage:${targetId}`);
      return result ? [result] : [];
    });
  }
  calibratedInstances(target) {
    return new Set([...this.calibrationByTarget.entries()].flatMap(([key, result]) => key.startsWith(`${target}:`) && result.state === "applied_pending_restart_verification" && result.gain_evidence?.flash_saved ? [result.gain_evidence.instance_id] : []));
  }
  calibrationContinuationBlocked(target) {
    return this.navigationBusy() || Boolean(this.session?.gain_recovery) || ["calibration_outcome_indeterminate", "restart_failed", "preflight_failed"].includes(this.session?.state ?? "") || [...this.calibrationByTarget].some(([key, result]) => key.startsWith(target + ":") && result.state !== "applied_pending_restart_verification");
  }
  unrunReferences(target) {
    if (target === "current") return [...this.currentReferences].filter(([channel, value]) => value > 0 && this.calibrationByTarget.get("current:" + channel)?.state !== "applied_pending_restart_verification").map(([channel]) => "CT" + channel);
    return [...this.voltageReferences].filter(([id2, value]) => value > 0 && !this.voltageReferenceComplete(id2)).map(([id2]) => this.voltageReferenceLabel(id2));
  }
  calibrationContinueLabel(target) {
    if (this.unrunReferences(target).length) return "Keep entered references unchanged and continue";
    if (this.hasCompletedCalibration(target)) return target === "voltage" ? "Continue to Current" : "Continue";
    const any = [...this.calibrationByTarget].some(([key, result]) => key.startsWith(target + ":") && result.state === "applied_pending_restart_verification");
    return any ? "Keep remaining gains and continue" : "Keep existing " + target + " calibration";
  }
  calibrationContinuation(target) {
    const unrun = this.unrunReferences(target);
    return b`${this.calibrationContinuationBlocked(target) && !this.navigationBusy() ? b`<p class="warning-band" role="status">Resolve the unsuccessful calibration using the recovery actions before continuing.</p>` : A}
      ${unrun.length ? b`<p class="warning-band" role="status">References entered for ${unrun.join(", ")} have not been applied. Calibrate them, or explicitly keep their existing gains below.</p>` : A}`;
  }
  hasCompletedCalibration(target) {
    if (target === "voltage") return this.voltageGroupKeys().every((targetId) => this.calibrationByTarget.get(`voltage:${targetId}`)?.state === "applied_pending_restart_verification");
    const channels = this.meterConfiguration?.configuration.channels.filter((channel) => channel.enabled).map((channel) => channel.channel) ?? this.inventory?.channels.map((channel) => channel.channel) ?? Array.from({ length: this.topology?.ct_count ?? 0 }, (_2, index) => index + 1);
    return channels.length > 0 && channels.every((channel) => this.calibrationByTarget.get(`current:${channel}`)?.state === "applied_pending_restart_verification");
  }
  stabilityFor(target) {
    const targetIds = target === "voltage" ? this.selectedVoltageReferences().map((item) => item.referenceId) : this.currentReferenceEntries().map((item) => String(item.channel));
    const results = targetIds.flatMap((targetId) => {
      const result = this.stabilityByTarget.get(`${target}:${targetId}`);
      return result ? [result] : [];
    });
    if (!results.length) return null;
    return {
      target,
      target_id: target === "voltage" ? `Board ${this.board + 1}` : `Current group ${Math.floor((this.channel - 1) / 3) + 1}`,
      stable: results.length === targetIds.length && results.every((result) => result.stable),
      windows: results.flatMap((result) => result.windows)
    };
  }
  async run(operation, fallback, isCurrent = () => true) {
    this.error = "";
    try {
      await operation();
    } catch (error) {
      if (!isCurrent()) return;
      if (error.code === "calibration_unstable") this.stabilityByTarget = /* @__PURE__ */ new Map();
      this.fail(error, this.safeErrorMessage(error, typeof fallback === "function" ? fallback() : fallback));
    }
    if (isCurrent()) this.requestUpdate();
  }
  safeErrorMessage(error, fallback) {
    const code = error.code;
    const board = offsetBoardLabel(this.board);
    if (code === "offset_communication_failed") return `The selected ${board} could not verify meter-chip communication. Check the meter connection and retry. Existing recovery data is unchanged.`;
    if (code === "meter_communication_failed") return this.step === "offset" ? `The selected ${board} could not verify meter-chip communication. Check the meter connection and retry. Existing recovery data is unchanged.` : "Meter-chip communication could not be verified. Check the meter connection and retry.";
    if (code === "meter_unavailable") return "The meter is offline or its ESPHome API is unreachable. Restore its connection in Home Assistant and retry.";
    if (code === "calibration_unstable") return "Readings changed. Keep the load steady and check stability again.";
    if (code === "interrupted_gain_recovery") return "Repeat gain calibration on the affected meter groups before finishing.";
    if (code === "partial_label_update") return "Some Home Assistant names could not be saved. Review the remaining names before retrying.";
    if (code === "offset_diagnostics_incomplete") return `Fresh offset diagnostics for the selected ${board} were incomplete. Retry to request fresh diagnostics. Existing recovery data is unchanged.`;
    if (code === "offset_chip_identity_unavailable") return `The meter-chip mapping for the selected ${board} could not be verified from the authoritative configuration. Review the source/package definitions and retry. Existing recovery data is unchanged.`;
    if (code === "offset_tables_unavailable") return `The meter did not report all offset values needed to back up this calibration stage for the selected ${board}. This can happen before the first offset calibration, even when the firmware supports offset calibration. Retry to request fresh diagnostics, or choose Skip offset calibration to continue with voltage/current calibration. Existing recovery data is unchanged.`;
    if (code === "source_owned_totals") return "Edit these existing totals in ESPHome Device Builder to preserve their energy links and entity identities.";
    if (code === "generated_total_id_conflict") return "Rename one of the totals so its generated sensor IDs are unique and do not conflict with existing sensors.";
    return code === "stale_confirmation" ? "This confirmation expired. Reload live data and review again." : code === "stale_handle" ? "The selected device changed or is no longer available. Rescan and try again." : fallback;
  }
  fail(_error, safeMessage) {
    this.error = safeMessage;
    this.announcement = safeMessage;
    this.requestUpdate();
  }
  stepBody() {
    if (this.step === "ct" && this.labelReview) return labelReviewStep(this.labelReview, this.navigationBusy(), {
      back: () => {
        this.labelReview = null;
        this.navigate("ct");
      },
      review: (replace) => void this.reviewLabels(replace),
      apply: () => void this.applyLabels()
    });
    if (this.step === "setup") return b`${setupDeviceStep({
      snapshot: this.setup,
      addonCount: this.addonCount,
      connection: this.connection,
      busyAction: this.pendingAction,
      discoverOnly: Boolean(this.topology),
      firmwareCatalog: this.firmwareCatalog(),
      importFailedDeviceId: this.importFailedDeviceId,
      existingCandidates: this.existingCandidates,
      inspection: this.existingInspection,
      existingSearchComplete: this.existingSearchComplete
    }, {
      setAddon: (value) => this.setAddonCount(value),
      setConnection: (value) => {
        this.connection = value;
        this.refreshFirmwareOptions();
      },
      rescan: () => void this.rescan(),
      configure: (id2) => void this.configureDevice(id2),
      adopt: (id2) => void this.adopt(id2),
      findExisting: () => void this.findExistingMeters(),
      inspectExisting: (id2) => void this.inspectExistingMeter(id2),
      adoptInspected: (id2) => void this.adopt(id2)
    })}
      ${this.topology ? topologyStep(
      this.topology,
      this.selectedProjectVersion(),
      () => {
        this.selectDevice(null);
        this.navigate("setup");
      },
      () => void (this.selectedConfigurationAvailable() ? this.loadInventory() : this.navigate("calibration-plan")),
      this.error === "Topology mismatch",
      this.pendingAction.startsWith("topology:") || this.pendingAction === "inventory" || this.pendingAction === "session" || this.pendingAction === "prepare-calibration",
      this.calibrationPreparation,
      () => void this.prepareCalibration()
    ) : A}`;
    if (this.step === "legacy-review" && this.meterConfiguration) return existingConfigurationStep(
      this.meterConfiguration,
      {
        configurationFilename: this.selectedConfiguration() ?? "Unavailable",
        projectName: this.selectedProjectName() ?? this.meterConfiguration.topology.project_name,
        projectVersion: this.selectedProjectVersion() ?? "Unavailable",
        boardCount: this.meterConfiguration.topology.board_count,
        ctCount: this.meterConfiguration.topology.ct_count
      },
      () => this.chooseExistingConfiguration("manage_with_helper"),
      () => this.chooseExistingConfiguration("calibrate_only"),
      () => this.back()
    );
    if (this.step === "meter" && this.meterSettingsDraft && this.meterConfiguration) return meterSettingsStep(
      this.meterSettingsDraft,
      this.meterConfiguration.voltage_transformer_catalog,
      this.multiReferencePreparationAcknowledged,
      (draft) => this.updateMeterSettings(draft),
      (value) => this.setMeterProfile(value),
      (value) => this.setMeterFrequency(value),
      (referenceId, value) => this.setMeterNominalVoltage(referenceId, value),
      (value) => {
        this.multiReferencePreparationAcknowledged = value;
        if (this.meterConfiguration) this.updateCircuitConfiguration({
          ...this.meterConfiguration.configuration,
          multi_reference_preparation_acknowledged: value
        }, false);
        this.requestUpdate();
      },
      () => this.back(),
      () => void this.continueFromMeterSettings(),
      this.packageOptions,
      (options) => this.setPackageOptions(options),
      this.meterProfileConfirmed,
      (value) => {
        this.meterProfileConfirmed = value;
        this.requestUpdate();
      },
      this.configurationMode ?? "helper_managed",
      this.packageCapabilities
    );
    if (this.step === "ct" && this.inventory) return b`<div ?inert=${this.pendingAction === "session"}>${ctInventoryStep({
      inventory: this.inventory,
      ...this.meterConfiguration ? { editor: this.editorState(), totalsOnly: this.totalsOpen, totalsFromHome: this.homeTotals } : {},
      impact: this.totalGraphState === "ready" ? this.meterConfiguration?.configuration_impact ?? null : null,
      board: this.board,
      drafts: this.visibleDrafts(),
      actionLabel: this.labelOnly && this.labelEdits.size ? this.meterConfiguration ? "Review Home Assistant names" : "Save Home Assistant names" : !this.labelOnly && this.hasCanonicalChanges() ? "Review configuration changes" : "Continue to calibration",
      busyLabel: this.labelOnly ? "Checking Home Assistant names…" : this.hasCanonicalChanges() ? "Preparing configuration review…" : "Continuing to calibration…",
      blockedReason: !this.labelOnly && !this.legacyCircuitSemanticsConfirmed && this.configurationMode === "legacy_editable" ? "Confirm used/unused channels and circuit roles on Circuits & CTs." : "",
      labelOnly: this.labelOnly,
      busy: this.pendingAction === "session",
      configuration: this.labelOnly ? null : this.meterConfiguration?.configuration ?? null,
      managedTotals: this.configurationMode !== "runtime_only" && this.meterConfiguration?.capabilities.configuration_authoritative === true && totalsEditable(this.meterConfiguration, "managed_advanced_totals"),
      managedTotalsReason: this.meterConfiguration?.capabilities.reason_codes.join(", ") ?? "",
      allowPreserveExistingGain: this.configurationMode === "legacy_editable",
      continueAllowed: !this.previousDraft && (this.labelOnly || (!this.meterConfiguration || this.totalGraphState === "ready") && (this.configurationMode !== "legacy_editable" || this.existingConfigurationChoice !== "manage_with_helper" || this.labelOnly || this.legacyCircuitSemanticsConfirmed)),
      totals: this.meterConfiguration?.totals ?? null,
      nativeTotalsReadable: this.meterConfiguration?.capabilities.native_totals_readable === true,
      nativeTotalsWritable: Boolean(this.meterConfiguration && totalsEditable(this.meterConfiguration, "native_totals_writable")),
      nativePreview: this.totalGraphState === "ready" ? this.totalGraphPreview : null,
      freshTotals: this.totalGraphState === "ready",
      nativeGraphState: this.totalGraphState,
      automaticTotalsWritable: this.configurationMode !== "runtime_only" && this.meterConfiguration?.capabilities.configuration_authoritative === true && totalsEditable(this.meterConfiguration, "managed_automatic_totals"),
      meterInventory: this.meterConfiguration,
      automaticSourcesFresh: this.automaticSourcesFresh(),
      existingConfiguration: this.journeyOrigin === "existing_meter" && this.sourceMeterConfiguration?.deviceId === this.selectedDeviceId && this.sourceMeterConfiguration?.meter.source_sha256 === this.meterConfiguration?.source_sha256 ? this.sourceMeterConfiguration?.meter.configuration ?? null : null,
      reviewRequirements: this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === "manage_with_helper" && !this.labelOnly ? b`
        <label class="check-row legacy-semantics"><input type="checkbox" aria-label="I reviewed used/unused channels and circuit roles" .checked=${this.legacyCircuitSemanticsConfirmed} @change=${(event) => {
        this.legacyCircuitSemanticsConfirmed = event.target.checked;
        if (this.legacyCircuitSemanticsConfirmed && this.meterConfiguration) this.updateCircuitConfiguration(this.meterConfiguration.configuration);
        else this.requestUpdate();
      }} />I reviewed used/unused channels and circuit roles</label>` : A
    }, {
      setBoard: (board) => {
        this.board = board;
        this.requestUpdate();
      },
      editorSearch: (value) => this.changeSearch(value),
      toggleSelection: (channel) => {
        if (!this.selectedChannels.delete(channel)) this.selectedChannels.add(channel);
        this.requestUpdate();
      },
      fixChannel: (channel, field) => void this.focusChannel(channel, field),
      undoChannel: (channel) => this.undoChannel(channel),
      discardAll: () => this.discardEdits(),
      applyBulk: (channels, patch) => this.applyBulk(channels, patch),
      retryValidation: () => {
        this.error = "";
        this.totalGraphState = "pending";
        this.requestUpdate();
        void this.refreshTotalGraph(this.meterConfiguration.configuration);
      },
      openLive: () => {
        this.liveFromCircuits = true;
        this.surface = "live";
        this.focusHeading = true;
        this.requestUpdate();
      },
      openTotals: () => {
        this.totalsOpen = true;
        this.navigate("ct");
      },
      update: (channel, patch) => this.updateDraft(channel, patch),
      back: () => {
        if (this.totalsOpen && this.homeTotals) this.showHome();
        else if (this.totalsOpen) {
          this.totalsOpen = false;
          this.navigate("ct");
        } else this.back();
      },
      review: () => void this.continueFromCt(),
      updateConfiguration: (configuration) => this.updateCircuitConfiguration(configuration),
      disableChannel: (channel) => this.disableCircuit(channel),
      setLabelOnly: (value) => {
        this.labelOnly = value;
        this.selectedChannels.clear();
        this.search = "";
        this.requestUpdate();
      },
      ...this.hasCanonicalChanges() ? { skip: () => {
        this.skipCircuitChanges = true;
        this.navigate("calibration-plan");
      } } : {}
    })}</div>`;
    if (this.step === "save-calibration" && !this.transaction && this.offsetRecoveryPending()) return offsetPersistence({
      offsetFinalization: this.offsetFinalization,
      restartResult: this.restartResult,
      hasPendingGains: this.session?.has_pending_gain_calibration === true,
      busy: this.navigationBusy(),
      restartBusy: this.restartBusy
    }, {
      backToOffsets: () => this.navigate("offset"),
      restart: () => void this.restart(),
      review: () => void this.reviewOffsetFinalization(),
      reconcile: () => void this.reconcileOffsetFinalization()
    });
    if (this.step === "save-calibration" && !this.transaction && this.restartResult?.source_handoff_available) return calibrationPersistence({ busy: this.navigationBusy(), installed: this.restartResult.source_handoff_firmware_installed }, {
      keep: () => this.keepCalibrationInFlash(),
      save: () => void (this.restartResult?.source_handoff_firmware_installed ? this.clearCalibrationHandoff() : this.reviewCalibrationHandoff())
    });
    if (this.step === "install-configuration" || this.step === "save-calibration") return buildInstallStep({
      purpose: this.transaction?.purpose ?? (this.step === "save-calibration" ? "save_calibration" : "install_configuration"),
      status: this.transaction,
      configuration: this.meterConfiguration?.configuration ?? null,
      sourceMeter: this.sourceMeterConfiguration?.meter ?? null,
      impact: this.totalGraphState === "ready" ? this.meterConfiguration?.configuration_impact ?? null : null,
      reviewBackBusy: this.pendingAction === "review-back",
      correctionPending: this.reviewCorrection !== null,
      pendingAction: this.pendingAction,
      legacyMigration: this.configurationMode === "legacy_editable" && this.existingConfigurationChoice === "manage_with_helper",
      meterInventory: this.meterConfiguration,
      totalPreview: this.totalGraphState === "ready" ? this.totalGraphPreview : null
    }, {
      apply: () => void this.transactionAction("apply"),
      compile: () => void this.transactionAction("compile"),
      install: () => void (this.calibrationHandoff && this.transaction?.state === "verified" && this.restartResult?.source_handoff_firmware_installed ? this.clearCalibrationHandoff() : this.transactionAction("install")),
      rollback: () => void this.transactionAction("rollback"),
      back: () => this.back(),
      continueFlow: () => this.navigate(this.step === "save-calibration" ? "summary" : "calibration-plan")
    });
    if (this.step === "safety") return safetyStep(
      this.session,
      this.safetyAcknowledged,
      (value) => {
        this.safetyAcknowledged = value;
        this.requestUpdate();
      },
      () => void this.acknowledgeSafety(),
      () => void this.cancelSession(),
      () => this.back(),
      this.pendingAction === "safety"
    );
    if (this.step === "calibration-plan") return calibrationPlanStep(
      this.calibrationPlan,
      (plan) => {
        this.calibrationPlan = plan;
        this.requestUpdate();
      },
      () => this.back(),
      this.workflowContext().configurationMode === "runtime_only",
      this.navigationBusy(),
      () => void this.continueCalibrationPlan(),
      this.calibrationProgress()
    );
    if (this.step === "offset") return offsetStep({
      topology: this.topology,
      session: this.session,
      board: this.board,
      stage: this.offsetStage,
      acknowledged: this.offsetAcknowledged[this.offsetStage - 1] ?? false,
      retryConfirmed: this.offsetRetryConfirmed,
      readiness: this.offsetReadinessByTarget.get(this.offsetKey()) ?? null,
      result: this.offsetResultByTarget.get(this.offsetKey()) ?? null,
      busy: this.offsetBusy || this.pendingAction === "reconnect",
      stock: this.stockOffsetMode() ? {
        preparation: this.offsetPreparation,
        backupAcknowledged: this.offsetBackupAcknowledged,
        setBackup: (value) => {
          this.offsetBackupAcknowledged = value;
          this.requestUpdate();
        },
        prepare: () => void this.reviewOffsetPreparation()
      } : null
    }, {
      selectBoard: (value) => {
        this.board = value;
        this.offsetRetryConfirmed = false;
        this.requestUpdate();
      },
      selectStage: (value) => {
        if (value === 1 || this.session?.offset_boards?.every((item) => item.stages[0]?.state === "completed")) {
          this.offsetStage = value;
          this.board = 0;
          this.offsetRetryConfirmed = false;
          this.requestUpdate();
        }
      },
      setAcknowledged: (value) => {
        this.offsetAcknowledged = this.offsetAcknowledged.map((current, index) => index === this.offsetStage - 1 ? value : current);
        this.requestUpdate();
      },
      setRetryConfirmed: (value) => {
        this.offsetRetryConfirmed = value;
        this.requestUpdate();
      },
      check: () => void this.checkOffsetReadiness(),
      calibrate: () => void this.calibrateOffset(),
      reconnect: () => void this.reconnectSession(),
      skip: () => void this.skipOffset(),
      back: () => this.back(),
      continueOffset: () => this.continueOffset()
    });
    if (this.step === "voltage") return b`${(this.calibrationMeterSettings ?? this.meterSettingsDraft)?.warnings.includes("slow_interval_extends_calibration") ? b`<div class="warning-band" role="status">This meter uses a ${(this.calibrationMeterSettings ?? this.meterSettingsDraft).update_interval_s}-second update interval. Calibration takes longer; keep the reference stable until each check finishes.</div>` : A}${voltageStep(
      this.topology,
      this.session,
      this.board,
      this.voltageReferenceIds().map((id2, index) => this.voltageReferences instanceof Map ? this.voltageReferences.get(id2) ?? 0 : this.voltageReferences[index] ?? 0),
      this.voltageReferenceIds().map((id2) => this.voltageReferenceLabel(id2)),
      this.stabilityFor("voltage"),
      this.voltageResultsForBoard(),
      this.navigationBusy(),
      (value) => {
        this.board = value;
        this.requestUpdate();
      },
      (index, value) => {
        const id2 = this.voltageReferenceIds()[index];
        if (id2) this.voltageReferences = new Map(this.voltageReferences).set(id2, value);
        this.requestUpdate();
      },
      () => void this.checkStability("voltage"),
      () => void this.calibrate("voltage"),
      () => void this.reconnectSession(),
      () => void this.cancelSession(),
      this.selectedVoltageReferences().length > 0 && this.gainTargetAllowed("voltage", this.selectedVoltageReferences().map((item) => item.referenceId)),
      this.liveCalibration("voltage")
    )}
      ${this.calibrationContinuation("voltage")}
       <footer class="action-footer offset-footer"><button class="secondary" ?disabled=${this.navigationBusy() || this.session?.gain_recovery} @click=${() => this.back()}>Back</button>
        <button class="primary" ?disabled=${this.calibrationContinuationBlocked("voltage")} @click=${() => {
      this.voltageSkipped = !this.hasCompletedCalibration("voltage");
      this.navigate("current");
    }}>${this.calibrationContinueLabel("voltage")}</button></footer>`;
    if (this.step === "current") return b`${currentStep(
      this.topology,
      this.calibrationInventory ?? this.inventory,
      this.session,
      this.channel,
      this.currentReferences,
      this.reportingMultiplier,
      this.stabilityFor("current"),
      this.resultFor("current"),
      this.calibratedInstances("current"),
      (value) => {
        this.channel = value;
        this.requestUpdate();
      },
      (channel, value) => {
        const references = new Map(this.currentReferences);
        if (value === null || !Number.isFinite(value) || value <= 0) references.delete(channel);
        else references.set(channel, value);
        this.currentReferences = references;
        this.requestUpdate();
      },
      (value) => {
        this.reportingMultiplier = value;
        this.requestUpdate();
      },
      () => void this.checkStability("current"),
      () => void this.calibrate("current"),
      () => void this.reconnectSession(),
      () => void this.cancelSession(),
      this.navigationBusy(),
      this.gainTargetAllowed("current", this.currentReferenceEntries().map((item) => String(item.channel))),
      this.liveCalibration("current"),
      this.disabledCalibrationChannels()
    )}
      ${this.calibrationContinuation("current")}
       <footer class="action-footer offset-footer"><button class="secondary" ?disabled=${this.navigationBusy() || this.session?.gain_recovery} @click=${() => this.back()}>Back</button>
        <button class="primary" ?disabled=${this.calibrationContinuationBlocked("current")} @click=${() => {
      this.currentSkipped = !this.hasCompletedCalibration("current");
      void this.finishCurrent();
    }}>${this.finishBusy ? "Finishing…" : this.calibrationContinueLabel("current")}</button></footer>`;
    if (this.step === "restart") return restartStep(
      this.session?.state ?? this.error,
      this.restartResult,
      Boolean(this.transaction?.rollback_available),
      this.restartBusy,
      () => void this.restart(),
      () => void this.transactionAction("rollback"),
      () => this.back()
    );
    if (this.step === "summary") return summaryStep({
      topology: this.topology,
      session: this.session,
      transaction: this.transaction,
      stability: this.stabilityByTarget,
      calibration: this.calibrationByTarget,
      restart: this.restartResult,
      completedWithoutChanges: this.completedWithoutChanges,
      projectVersion: this.selectedProjectVersion(),
      meterConfiguration: this.verifiedMeterConfiguration,
      impact: this.verifiedMeterConfiguration?.configuration_impact ?? null,
      configurationMode: this.workflowContext().configurationMode,
      legacyChoice: this.existingConfigurationChoice,
      configurationInstalled: this.configurationInstalled,
      handoffDeclined: this.handoffDeclined,
      sourceConfiguration: this.configurationMode === "legacy_editable" && this.sourceMeterConfiguration?.deviceId === this.selectedDeviceId && this.sourceMeterConfiguration?.meter.source_sha256 === this.meterConfiguration?.source_sha256 ? this.sourceMeterConfiguration?.meter ?? null : null,
      offsetFinalization: this.offsetFinalization,
      newCycleAcknowledged: this.offsetBackupAcknowledged,
      busy: Boolean(this.pendingAction)
    }, {
      saveCalibration: () => void (this.restartResult?.source_handoff_firmware_installed ? this.clearCalibrationHandoff() : this.reviewCalibrationHandoff()),
      back: () => this.back(),
      finish: () => this.finishFlow("Meter configuration and calibration are complete."),
      keepCalibrationInFlash: () => this.keepCalibrationInFlash(),
      setNewCycleAcknowledged: (value) => {
        this.offsetBackupAcknowledged = value;
        this.requestUpdate();
      },
      newCycle: () => void this.beginOffsetCycle()
    });
    return b`<section class="step-content"><div class="info-band" role="status"><strong>${this.step === "ct" ? "Circuits & CTs are not loaded" : "Live step data is not loaded"}</strong><p>Go back and reload the live device data.</p></div>
      <footer class="action-footer"><button class="secondary" @click=${() => this.back()}>Back</button></footer></section>`;
  }
  firmwareCatalog() {
    const loading = this.firmwareCatalogState === "loading";
    return b`<section class="step-content" aria-labelledby="firmware-heading">
      <h2 id="firmware-heading">Install firmware</h2>
      <ol class="firmware-steps">
        <li>Connect the ESP32 to your computer with a USB cable.</li>
        <li>Click <strong>Install firmware</strong>, select the ESP32's <strong>CP2102 USB to UART</strong>, then click <strong>Connect</strong>.</li>
        <li>Select <strong>Install CircuitSetup 6 Channel Energy Meter</strong> in ESP Web Tools.</li>
        <li>Before clicking <strong>Install</strong>, hold the ESP32's right <strong>IO0</strong> (or <strong>BOOT</strong>) button.</li>
      </ol>
      <label>ESPHome firmware version
        <select data-action="firmware-version" ?disabled=${loading || this.firmwareCatalogState !== "ready" || !this.resolvedFirmwareOptions.length}
          @change=${(event) => this.selectFirmwareVersion(event.target.value)}>
          ${this.resolvedFirmwareOptions.map((option, index) => b`<option value=${option.version} ?selected=${option.version === this.selectedEspHomeVersion}>${option.version}${index === 0 ? " (newest)" : ""}</option>`)}
        </select>
      </label>
      ${this.firmwareCatalogState === "error" ? b`<div class="error-panel" role="status">
        <strong>${this.firmwareCatalogError}</strong>
        <button class="secondary" data-action="firmware-retry" @click=${() => this.retryFirmwareIndex()}>Retry</button>
      </div>` : A}
      ${loading ? b`<p role="status">Loading firmware versions…</p>` : A}
      ${this.firmwareCatalogState === "ready" && !this.resolvedFirmwareOptions.length ? b`<p role="status">No firmware version is available for this hardware.</p>` : A}
      ${this.firmwareCatalogState === "ready" ? espWebInstaller(this.selectedFirmware()) : A}
    </section>`;
  }
  render() {
    if (this.surface === "live" && this.topology) return this.renderReadings();
    if (this.surface === "home" && this.overview) return this.renderHome();
    const context = this.workflowContext();
    const phases = workflowPhases(context, this.step);
    const activePhase = phases.find((phase) => phase.status === "current");
    const substeps = activePhase?.id === "calibration" ? calibrationSubsteps(context, this.step) : [];
    return b`
      <div class="app">
        ${workflowProgress(
      phases,
      this.mobileStepsOpen,
      () => {
        this.mobileStepsOpen = !this.mobileStepsOpen;
        this.requestUpdate();
      },
      () => this.returnToSetup(),
      this.navigationBusy() || !canLeaveTransaction(this.transaction) || Boolean(this.restartResult?.source_handoff_firmware_installed && this.restartResult.source_authority !== "configuration")
    )}
        <main>
          <div class="product-title">CircuitSetup Energy Meter Helper</div>
          <h1 id="step-heading" tabindex="-1">${this.step === "summary" ? summaryOutcome({
      configurationMode: this.workflowContext().configurationMode,
      legacyChoice: this.existingConfigurationChoice,
      completedWithoutChanges: this.completedWithoutChanges,
      configurationInstalled: this.configurationInstalled,
      restart: this.restartResult,
      verifiedConfiguration: this.verifiedMeterConfiguration !== null
    }).heading : this.labelReview && this.step === "ct" ? "Home Assistant names" : this.totalsOpen ? "Manage totals" : ROUTE_LABELS[this.step]}</h1>
          ${substeps.length ? b`<nav class="calibration-subprogress" aria-label="Calibration progress"><ol>
            ${substeps.map((substep, index) => b`<li class=${substep.status}
              aria-current=${substep.status === "current" ? "step" : A}>
              <span>${index + 1}</span> ${CALIBRATION_LABELS[substep.id]}
            </li>`)}
          </ol></nav>` : A}
          ${this.error ? b`<div class="error-panel" role="alert" tabindex="-1"><strong>${this.error}</strong></div>` : A}
          ${this.previousDraftNotice()}
          ${this.storageWarning ? b`<p class="warning-band" role="status">Tab storage is unavailable. Keep this panel open until you save your edits.</p>` : A}
          ${this.totalsIntentNeedsResolution() || this.hasUnsupportedCalibrationChanges() && (this.session?.has_pending_calibration || this.restartResult) && ["restart", "save-calibration", "summary"].includes(this.step) ? b`<button class="secondary"
              ?disabled=${Boolean(this.pendingAction)} @click=${() => this.discardUnsupportedCalibrationChanges()}>Discard local configuration choices and continue calibration</button>` : A}
          ${this.transaction?.state === "verified" && (this.configurationInstalled && this.transaction.full_meter_configuration_verified || this.transaction.redacted_diff === "" && this.transaction.progress.includes("metadata_persisted")) && !this.verifiedMeterConfiguration && this.configurationMode !== "runtime_only" ? b`<button class="secondary"
              ?disabled=${this.totalGraphState === "pending"} @click=${() => void this.refreshInstalledConfiguration()}>Retry totals inventory refresh</button>` : A}
          ${this.topology && this.step !== "setup" ? b`<p class="info-band selected-meter" role="status"><strong>${this.setup?.devices.find((device2) => device2.entry_id === this.selectedDeviceId)?.title ?? "Selected meter"}</strong> · ${this.topology.ct_count} CTs · Hardware checked</p>` : A}
          ${this.stepBody()}
          ${this.step === "summary" && (this.completedWithoutChanges || this.calibrationByTarget.size) ? visualCalibration(this.calibrationProgress()) : A}
          ${!["setup", "legacy-review", "meter", "voltage", "current", "summary"].includes(this.step) ? technicalDetails(this.topology, this.session, this.transaction, this.stabilityByTarget, this.calibrationByTarget, this.restartResult, this.completedWithoutChanges) : A}
          <div class="sr-status" role="status" aria-live="polite">${this.announcement}</div>
        </main>
      </div>
    `;
  }
}
if (!customElements.get("circuitsetup-energy-meter-helper-panel")) {
  customElements.define("circuitsetup-energy-meter-helper-panel", CircuitSetupPanel);
}
export {
  CircuitSetupPanel
};
