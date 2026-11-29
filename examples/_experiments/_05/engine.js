(function(Document, document) {
  "use strict";

  /*
  * DOM++ builder engine.
  * Provides the virtual element descriptor, DOM reconciliation, and component
  * render/rerender primitives. Can be loaded and tested independently.
  */

  // SVG elements need their namespace when they are created.
  const SVG_NS = "http://www.w3.org/2000/svg";
  const attachedEventsByNode = new WeakMap();
  const elementKeysByNode = new WeakMap();

  function persistElementKey(node, key) {
    if (!node) {
      return;
    }

    if (key == null) {
      elementKeysByNode.delete(node);
    } else {
      elementKeysByNode.set(node, key);
    }
  }

  /**
   * SVG-only tags use createElementNS. Tags shared by HTML and SVG are omitted
   * because their namespace depends on the parent element.
   */
  const svgOnlyTags = new Set([
    "svg",
    "circle",
    "path",
    "rect",
    "line",
    "polyline",
    "polygon",
    "ellipse",
    "g",
    "defs",
    "use",
    "symbol",
    "text",
    "tspan",
    "textPath",
    "image",
    "foreignObject",
    "mask",
    "clipPath",
    "pattern",
    "linearGradient",
    "radialGradient",
    "stop",
    "filter",
    "feGaussianBlur",
    "feColorMatrix",
    "animate",
    "animateTransform",
    "animateMotion",
    "marker",
    "view",
    "switch",
  ]);

  // Convert CSS property names from server styles to JavaScript style keys.
  function toJavaScriptStyleName(name) {
    return name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
  }

  const HTTP_PROTOCOLS = new Set(["http:", "https:"]);
  const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
  const URL_ATTRIBUTES = new Set([
    "href",
    "xlink:href",
    "src",
    "action",
    "formaction",
    "poster",
    "cite",
    "background",
    "data",
    "manifest",
    "codebase",
    "longdesc",
    "profile",
    "usemap",
  ]);
  const URL_LIST_ATTRIBUTES = new Set(["srcset", "imagesrcset"]);

  function validateURLAttribute(name, value) {
    const urls = URL_LIST_ATTRIBUTES.has(name)
      ? String(value).split(",").map((candidate) => candidate.trim().split(/\s+/, 1)[0])
      : [String(value)];
    const allowedProtocols = name === "href" || name === "xlink:href"
      ? LINK_PROTOCOLS
      : HTTP_PROTOCOLS;

    for (const urlValue of urls) {
      if (!urlValue) continue;

      // Strip control characters that can obscure a URL scheme before parsing.
      const normalizedURL = urlValue.replace(/[\u0000-\u001f\u007f]/g, "");
      let protocol;
      try {
        protocol = new URL(normalizedURL, document.baseURI).protocol;
      } catch {
        throw new TypeError(`Invalid URL value for the ${name} attribute.`);
      }

      if (!allowedProtocols.has(protocol)) {
        throw new TypeError(`Unsafe URL protocol for the ${name} attribute: ${protocol}`);
      }
    }
  }

  function validateAttribute(name, value) {
    if (value === false || value == null) return;

    const normalizedName = String(name).toLowerCase();
    if (normalizedName.startsWith("on")) {
      throw new TypeError(
        `Inline event attributes are disabled. Use setEvents() for ${name}.`
      );
    }
    if (normalizedName === "srcdoc") {
      throw new TypeError("The srcdoc attribute is disabled because it accepts HTML.");
    }
    if (normalizedName === "style") {
      throw new TypeError("Use setStyles() instead of setting the style attribute.");
    }

    if (URL_ATTRIBUTES.has(normalizedName) || URL_LIST_ATTRIBUTES.has(normalizedName)) {
      validateURLAttribute(normalizedName, value);
    }
  }

  // Normalize children into a flat list consumable by reconciliation.
  function normalizeChildren(children) {
    return (Array.isArray(children) ? children : [children])
      .flat(Infinity)
      .filter((child) => child != null && typeof child !== "boolean");
  }

  function isFragmentTag(tag) {
    return tag === "fragment" || tag === "#document-fragment";
  }

  // Enhance a child array so fragment-producing APIs can be updated fluently.
  function asFragmentChildren(children) {
    const list = normalizeChildren(children);
    if (!list.setChildren) {
      Object.defineProperty(list, "setChildren", {
        value(...nextChildren) {
          const next = normalizeChildren(nextChildren);
          list.splice(0, list.length, ...next);
          return list;
        },
        configurable: true,
      });
    }
    if (!list.setText) {
      Object.defineProperty(list, "setText", {
        value(text) {
          list.splice(0, list.length, text);
          return list;
        },
        configurable: true,
      });
    }
    return list;
  }

  // Compare and patch a child slot in place when possible.
  function reconcileSlot(previous, next, node) {
    if (previous instanceof ElementBuilder && next instanceof ElementBuilder) {
      if (previous.struct.tag === next.struct.tag && node) {
        previous.node = node;
        previous._patchFrom(next);
        return { child: previous, node: previous.node };
      }
      const nextNode = next._createNode();
      if (node && node.parentNode) {
        node.parentNode.replaceChild(nextNode, node);
      }
      return { child: next, node: nextNode };
    }

    if (previous === next) {
      return { child: next, node };
    }

    if (
      node &&
      node.nodeType === Node.TEXT_NODE &&
      (typeof next === "string" || typeof next === "number")
    ) {
      const text = String(next);
      if (node.nodeValue !== text) {
        node.nodeValue = text;
      }
      return { child: next, node };
    }

    if (next instanceof ElementBuilder) {
      const nextNode = next._createNode();
      if (node && node.parentNode) {
        node.parentNode.replaceChild(nextNode, node);
      }
      return { child: next, node: nextNode };
    }

    const nextNode =
      next && next.nodeType ? next : document.createTextNode(String(next));
    if (node && node.parentNode && node !== nextNode) {
      node.parentNode.replaceChild(nextNode, node);
    }
    return { child: next, node: nextNode };
  }

  // Store the old and new virtual fields needed by the reconciliation pass.
  const descriptorsByNode = new WeakMap();
  function adoptElement(node) {
    if (!node || node.nodeType !== 1) return null;
    let descriptor = descriptorsByNode.get(node);
    if (!descriptor) {
      descriptor = new ElementBuilder(node);
      descriptorsByNode.set(node, descriptor);
    }
    return descriptor;
  }

  function ElementBuilder(selector) {
    this.struct = {
      tag: null,
      key: null,
      attributes: {},
      styles: {},
      events: {},
      children: [],
    };

    this.node = null;

    if (selector && selector.nodeType === 1) {
      this.struct.tag = selector.tagName.toLowerCase();
      if (this.struct.tag === "script") {
        throw new TypeError(
          "Script elements cannot be managed by ElementBuilder. Use a trusted ESM import."
        );
      }
      this.node = selector;
      this.struct.key = elementKeysByNode.get(selector) ?? null;

      // Seed the virtual struct from server attributes and inline styles.
      this.struct.attributes = {};
      Array.from(selector.attributes).forEach((attribute) => {
        const normalizedName = attribute.name.toLowerCase();
        if (normalizedName === "style") return;

        try {
          validateAttribute(attribute.name, attribute.value);
          this.struct.attributes[attribute.name] = attribute.value;
        } catch {
          // Do not preserve unsafe server attributes when adopting existing DOM.
          selector.removeAttribute(attribute.name);
        }
      });

      for (let index = 0; index < selector.style.length; index += 1) {
        const cssName = selector.style[index];
        const propertyName = toJavaScriptStyleName(cssName);
        this.struct.styles[propertyName] = selector.style.getPropertyValue(cssName);
      }

      // Ignore indentation-only text nodes so descriptors match visual children.
      const preservesWhitespace =
        ["pre", "textarea", "script", "style"].includes(this.struct.tag);
      this.struct.children = [];
      Array.from(selector.childNodes).forEach((child) => {
        const isIndentedWhitespace =
          child.nodeType === Node.TEXT_NODE &&
          child.nodeValue.trim() === "" &&
          /[\r\n]/.test(child.nodeValue);

        if (isIndentedWhitespace && !preservesWhitespace) {
          selector.removeChild(child);
          return;
        }

        if (child.nodeType === 1) {
          this.struct.children.push(
            child.tagName.toLowerCase() === "script"
              ? child
              : adoptElement(child)
          );
        } else {
          this.struct.children.push(
            child.nodeType === Node.TEXT_NODE ? child.nodeValue : child
          );
        }
      });
    } else {
      if (typeof selector === "string" && selector.toLowerCase() === "script") {
        throw new TypeError(
          "Script elements cannot be created with ElementBuilder. Use a trusted ESM import."
        );
      }
      this.struct.tag = selector;
    }

    this._attachedEvents = this.node
      ? attachedEventsByNode.get(this.node) ?? {}
      : {};
  }

  // Apply attributes immediately when a DOM node exists; otherwise cache them.
  ElementBuilder.prototype.setAttributes = function(attrs) {
    attrs = attrs && typeof attrs === "object" ? attrs : {};
    for (const [name, value] of Object.entries(attrs)) {
      validateAttribute(name, value);
    }

    this.struct.attributes = { ...this.struct.attributes, ...attrs };

    if (this.node) {
      for (const [name, value] of Object.entries(attrs)) {
        if (value === false || value == null) {
          this.node.removeAttribute(name);
        } else {
          this.node.setAttribute(name, value === true ? "" : value);
        }
      }
    }

    return this;
  };

  // Styles follow the same descriptor-first, direct-update behavior.
  ElementBuilder.prototype.setStyles = function(styles) {
    styles = styles && typeof styles === "object" ? styles : {};
    this.struct.styles = { ...this.struct.styles, ...styles };

    if (this.node) {
      for (const [name, value] of Object.entries(styles)) {
        this.node.style[name] = value == null ? "" : value;
      }
    }

    return this;
  };

  // Replace changed event handlers so rerenders do not accumulate listeners.
  ElementBuilder.prototype.setEvents = function(events) {
    events = events && typeof events === "object" ? events : {};
    const nextEvents = { ...this.struct.events };

    for (const [name, handler] of Object.entries(events)) {
      const previousHandler = this._attachedEvents[name];

      if (typeof handler === "function") {
        if (this.node && previousHandler !== handler) {
          if (previousHandler) {
            this.node.removeEventListener(name, previousHandler);
          }
          this.node.addEventListener(name, handler);
          this._attachedEvents[name] = handler;
        }
        nextEvents[name] = handler;
      } else {
        if (this.node && previousHandler) {
          this.node.removeEventListener(name, previousHandler);
        }
        delete this._attachedEvents[name];
        delete nextEvents[name];
      }
    }

    this.struct.events = nextEvents;
    if (this.node) {
      attachedEventsByNode.set(this.node, this._attachedEvents);
    }

    return this;
  };

  // Text is represented as a normal child so it uses the same reconciliation.
  ElementBuilder.prototype.setText = function(text) {
    return this.setChildren([text]);
  };

  ElementBuilder.prototype.reset = function() {
    this.struct.styles = {};
    this.struct.attributes = {};
    this.struct.children = [];
    this.struct.events = {};

    if (this.node) {
      Array.from(this.node.attributes).forEach((attr) => {
        this.node.removeAttribute(attr.name);
      });
      this.node.removeAttribute("style");
      this.node.replaceChildren();
    }
    return this;
  };

  // Flatten arrays and discard null/boolean children before diffing the tree.
  ElementBuilder.prototype.setChildren = function(...children) {
    const nextChildren = normalizeChildren(children);

    if (this.node) {
      this._reconcileChildren(nextChildren);
    } else {
      this.struct.children = nextChildren;
    }

    return this;
  };

  // Materialize one DOM node and apply the descriptor's current fields.
  ElementBuilder.prototype._createNode = function() {
    if (this.node) {
      return this.node;
    }

    this.node = svgOnlyTags.has(this.struct.tag)
      ? document.createElementNS(SVG_NS, this.struct.tag)
      : document.createElement(this.struct.tag);

    this.setAttributes(this.struct.attributes);
    this.setStyles(this.struct.styles);
    this.setEvents(this.struct.events);

    this._reconcileChildren(this.struct.children);
    persistElementKey(this.node, this.struct.key);
    return this.node;
  };

  /*
  * Match keyed children by key and tag, then match unkeyed children by
  * position. Reuse matching nodes, replace changed nodes, and move nodes into
  * their new order.
  */
  ElementBuilder.prototype._reconcileChildren = function(nextChildren, previousChildrenOverride) {
    const previousChildren = previousChildrenOverride ?? this.struct.children;
    const previousNodes = Array.from(this.node.childNodes);
    const previousKeyedChildren = new Map();
    const nextKeys = new Set();

    previousChildren.forEach((child, index) => {
      if (!(child instanceof ElementBuilder) || child.struct.key == null) {
        return;
      }
      validateElementKey(child.struct.key);
      if (previousKeyedChildren.has(child.struct.key)) {
        throw new Error(`Duplicate child key: ${child.struct.key}`);
      }
      previousKeyedChildren.set(child.struct.key, {
        child,
        node: previousNodes[index],
      });
    });

    const reconciledChildren = [];
    const reconciledNodes = [];

    nextChildren.forEach((nextChild, index) => {
      let currentChild = null;
      let currentNode = null;

      if (nextChild instanceof ElementBuilder && nextChild.struct.key != null) {
        const key = nextChild.struct.key;
        validateElementKey(key);
        if (nextKeys.has(key)) {
          throw new Error(`Duplicate child key: ${key}`);
        }
        nextKeys.add(key);

        const previous = previousKeyedChildren.get(key);
        if (
          previous &&
          previous.child.struct.tag === nextChild.struct.tag &&
          previous.node?.nodeType === 1
        ) {
          currentChild = previous.child;
          currentNode = previous.node;
        }
      } else {
        const candidate = previousChildren[index];
        const candidateNode = previousNodes[index];
        const bothUnkeyedBuilders =
          candidate instanceof ElementBuilder &&
          nextChild instanceof ElementBuilder &&
          candidate.struct.key == null &&
          nextChild.struct.key == null &&
          candidate.struct.tag === nextChild.struct.tag &&
          candidateNode?.nodeType === 1;
        const bothText =
          (typeof candidate === "string" || typeof candidate === "number") &&
          (typeof nextChild === "string" || typeof nextChild === "number") &&
          candidateNode?.nodeType === Node.TEXT_NODE;

        if (bothUnkeyedBuilders || bothText) {
          currentChild = candidate;
          currentNode = candidateNode;
        } else if (candidateNode === nextChild && nextChild?.nodeType) {
          currentNode = candidateNode;
        }
      }

      if (currentChild instanceof ElementBuilder) {
        currentChild.node = currentNode;
        currentChild._patchFrom(nextChild);
        reconciledChildren.push(currentChild);
        reconciledNodes.push(currentNode);
        return;
      }

      if (
        currentNode?.nodeType === Node.TEXT_NODE &&
        (typeof nextChild === "string" || typeof nextChild === "number")
      ) {
        const nextText = String(nextChild);
        if (currentNode.nodeValue !== nextText) {
          currentNode.nodeValue = nextText;
        }
        reconciledChildren.push(nextChild);
        reconciledNodes.push(currentNode);
        return;
      }

      const nextNode = nextChild instanceof ElementBuilder
        ? nextChild._createNode()
        : nextChild?.nodeType
          ? nextChild
          : document.createTextNode(String(nextChild));

      reconciledChildren.push(nextChild);
      reconciledNodes.push(nextNode);
    });

    const nextNodeSet = new Set(reconciledNodes);
    for (const oldNode of previousNodes) {
      if (!nextNodeSet.has(oldNode)) {
        this.node.removeChild(oldNode);
      }
    }

    let anchor = null;
    for (let index = reconciledNodes.length - 1; index >= 0; index -= 1) {
      const node = reconciledNodes[index];
      if (node.parentNode !== this.node || node.nextSibling !== anchor) {
        this.node.insertBefore(node, anchor);
      }
      anchor = node;
    }

    this.struct.children = reconciledChildren;
  };

  // Keys must be stable primitive values to identify siblings across renders.
  function validateElementKey(key) {
    if (typeof key !== "string" && typeof key !== "number") {
      throw new TypeError("ElementBuilder child keys must be strings or numbers.");
    }
  }

  // Patch only changed fields, then reconcile the child descriptors.
  ElementBuilder.prototype._patchFrom = function(next) {
    const previousAttributes = this.struct.attributes;
    const nextAttributes = next.struct.attributes;
    for (const name of Object.keys(previousAttributes)) {
      if (!(name in nextAttributes)) {
        this.node.removeAttribute(name);
      }
    }
    this.setAttributes(nextAttributes);
    this.struct.attributes = { ...nextAttributes };

    const previousStyles = this.struct.styles;
    const nextStyles = next.struct.styles;
    for (const name of Object.keys(previousStyles)) {
      if (!(name in nextStyles)) {
        this.node.style[name] = "";
      }
    }
    this.setStyles(nextStyles);
    this.struct.styles = { ...nextStyles };
    for (const name of Object.keys(this.struct.events)) {
      if (!(name in next.struct.events)) {
        this.setEvents({ [name]: null });
      }
    }
    this.setEvents(next.struct.events);
    this.struct.events = { ...next.struct.events };

    const previousChildren = this.struct.children;
    this.struct = {
      tag: next.struct.tag,
      key: next.struct.key,
      attributes: { ...nextAttributes },
      styles: { ...nextStyles },
      events: { ...next.struct.events },
      children: previousChildren,
    };
    persistElementKey(this.node, this.struct.key);
    this._reconcileChildren(next.struct.children);
    return this;
  };

  /*
  * Attach descriptors to server-created nodes without treating omitted
  * children as deletions. Existing child nodes stay in the initial struct.
  */
  ElementBuilder.prototype._attachChildren = function(children) {
    const nextChildren = normalizeChildren(children);
    const previousChildren = this.struct.children;
    if (nextChildren.length === 0) {
      return this;
    }

    const usedChildren = new Set();
    const attachedChildren = nextChildren.map((nextChild, index) => {
      let matchIndex = -1;

      if (nextChild instanceof ElementBuilder && nextChild.struct.key != null) {
        matchIndex = previousChildren.findIndex((child, childIndex) =>
          !usedChildren.has(childIndex) &&
          child instanceof ElementBuilder &&
          child.struct.key === nextChild.struct.key &&
          child.struct.tag === nextChild.struct.tag
        );
      }

      // During first hydration, server nodes have no virtual keys yet. Adopt
      // the same-position node when its tag matches the descriptor.
      if (matchIndex < 0) {
        const candidate = previousChildren[index];
        if (
          !usedChildren.has(index) &&
          candidate instanceof ElementBuilder &&
          nextChild instanceof ElementBuilder &&
          candidate.struct.key == null &&
          candidate.struct.tag === nextChild.struct.tag
        ) {
          matchIndex = index;
        } else if (
          !usedChildren.has(index) &&
          (typeof candidate === "string" || typeof candidate === "number") &&
          (typeof nextChild === "string" || typeof nextChild === "number")
        ) {
          matchIndex = index;
        }
      }

      if (matchIndex < 0) {
        return nextChild;
      }

      usedChildren.add(matchIndex);
      const existingChild = previousChildren[matchIndex];
      if (existingChild instanceof ElementBuilder) {
        existingChild._attachFrom(nextChild);
        // Keep references held by callers (for example ComponentBuilder or a
        // directly updated title/menu) connected to the adopted server node.
        nextChild.node = existingChild.node;
        nextChild.struct = existingChild.struct;
        nextChild._attachedEvents = existingChild._attachedEvents;
        return nextChild;
      }
      return nextChild;
    });

    // Keep any server children omitted by a partial descriptor, while ordering
    // described children according to their virtual tree.
    previousChildren.forEach((child, index) => {
      if (!usedChildren.has(index)) attachedChildren.push(child);
    });

    this._reconcileChildren(attachedChildren, previousChildren);
    return this;
  };

  // Merge props and handlers onto an existing node while retaining its children.
  ElementBuilder.prototype._attachFrom = function(next) {
    this.struct.key = next.struct.key;
    persistElementKey(this.node, this.struct.key);
    this.setAttributes(next.struct.attributes);
    this.struct.attributes = {
      ...this.struct.attributes,
      ...next.struct.attributes,
    };

    this.setStyles(next.struct.styles);
    this.struct.styles = {
      ...this.struct.styles,
      ...next.struct.styles,
    };

    this.setEvents(next.struct.events);
    this.struct.events = {
      ...this.struct.events,
      ...next.struct.events,
    };

    if (next.struct.children.length > 0) {
      this._attachChildren(next.struct.children);
    }

    return this;
  };

  // Public bridge from a virtual descriptor to its DOM representation.
  ElementBuilder.prototype.toNode = function() {
    return this._createNode();
  };

  /*
  * JSX factory: elementBuilder(tag, props, ...children).
  * It separates attributes, styles, events, and keys into the virtual struct.
  */

  // Apply JSX/builder props (attributes, styles, events, class, key) to an element.
  function applyElementProps(element, props) {
    let elementKey = null;

    if (props) {
      const attrs = {};
      const events = {};

      let style;
      let className;

      for (const [propKey, value] of Object.entries(props)) {
        const normalizedKey = propKey.toLowerCase();

        // Event props: onClick, onclick, ONCLICK, OnClick, etc.
        if (normalizedKey.startsWith("on")) {
          const eventName = normalizedKey.slice(2);

          if (eventName) {
            events[eventName] = value;
          }
        } else if (
          normalizedKey === "styles" ||
          normalizedKey === "style"
        ) {
          style = value;
        } else if (
          normalizedKey === "classname" ||
          normalizedKey === "class"
        ) {
          className ??= value;
      } else if (normalizedKey === "key") {
        elementKey = value;
      } else if (normalizedKey === "children") {
        // children are passed separately; do not apply as a DOM attribute.
      } else {
        attrs[propKey] = value;
      }
      }

      if (className != null) {
        element.setAttributes({ class: className });
      }

      if (style != null) {
        element.setStyles(style);
      }

      if (Object.keys(events).length) {
        element.setEvents(events);
      }

      if (Object.keys(attrs).length) {
        element.setAttributes(attrs);
      }
    }

    return elementKey;
  }

  function elementBuilder(tag, props, ...children) {
    // React-style children: if props.children is present, use it as children
    // and ignore rest arguments. This supports
    //   function App({ children }) {}
    //   function App(_props) { _props.children }
    // alongside the existing
    //   function App(_props, ...children) {}
    let childrenFromProps = null;
    if (props && "children" in props && props.children != null) {
      childrenFromProps = props.children;
    }

    // Custom components.
    if (typeof tag === "function") {
      const resolvedProps = props ? { ...props } : {};
      if (childrenFromProps != null) {
        resolvedProps.children = childrenFromProps;
      } else if (children.length) {
        // Children arrive as rest args; also expose them as props.children so
        // that function App({ children }) {} and function App(_props) { _props.children }
        // also work without changing the call site. Rest args are still passed
        // so that function App(_props, ...children) {} keeps working.
        resolvedProps.children = children.length === 1 ? children[0] : children;
      }
      return tag(resolvedProps, ...children);
    }

    const element = tag && tag.nodeType === 1
      ? adoptElement(tag)
      : new ElementBuilder(tag);

    const elementKey = applyElementProps(element, props);
    element.struct.key = elementKey;
    persistElementKey(element.node, elementKey);

    // Use props.children if present, otherwise rest children.
    const finalChildren = childrenFromProps != null ? [childrenFromProps] : children;
    if (finalChildren.length) {
      element.setChildren(finalChildren);
    }

    return element;
  }

  // JSX fragment syntax returns a flat child array.
  elementBuilder.fragment = function(...children) {
    return asFragmentChildren(children);
  };

  /*
  * ComponentBuilder owns the render function and current virtual tree.
  * It renders immediately and returns the rendered result directly:
  * an ElementBuilder for element-producing components, or a reconciled child
  * array for array-producing components. The returned result is extended with
  * .rerender(callback?) to patch in place and enable cross-component updates.
  */
  function ComponentBuilder(builder) {
    let component = null;
    let isArrayComponent = false;
    let nodes = [];

    const materializeArray = (items) => {
      const nextItems = (Array.isArray(items) ? items : [items]).flat(Infinity);
      const oldNodes = nodes.slice();
      const nextNodes = [];

      let parent = null;
      let anchorAfter = null;
      for (let i = oldNodes.length - 1; i >= 0; i--) {
        const oldNode = oldNodes[i];
        if (oldNode && oldNode.parentNode) {
          parent = oldNode.parentNode;
          anchorAfter = oldNode.nextSibling;
          break;
        }
      }

      for (let i = 0; i < nextItems.length; i++) {
        const raw = nextItems[i];
        const nextChild =
          raw == null || typeof raw === "boolean" ? null : raw;
        const prev = Array.isArray(component) ? component[i] : undefined;
        const prevNode = oldNodes[i] || null;

        if (nextChild == null) {
          if (prevNode && prevNode.parentNode) {
            prevNode.parentNode.removeChild(prevNode);
          }
          nextItems[i] = null;
          nextNodes[i] = null;
          continue;
        }

        const slot = reconcileSlot(prev, nextChild, prevNode);
        nextItems[i] = slot.child;
        nextNodes[i] = slot.node;
      }

      for (let i = nextItems.length; i < oldNodes.length; i++) {
        const oldNode = oldNodes[i];
        if (oldNode && oldNode.parentNode) {
          oldNode.parentNode.removeChild(oldNode);
        }
      }

      if (parent) {
        let anchor = anchorAfter;
        for (let i = nextNodes.length - 1; i >= 0; i--) {
          const node = nextNodes[i];
          if (!node) {
            continue;
          }
          if (node.parentNode !== parent || node.nextSibling !== anchor) {
            parent.insertBefore(node, anchor);
          }
          anchor = node;
        }
      }

      // Keep a stable array identity so embedded references stay valid.
      if (Array.isArray(component)) {
        component.length = 0;
        component.push(...nextItems);
      } else {
        component = nextItems;
      }
      nodes = nextNodes;
      return component;
    };

    const instance = Object.freeze({
      render() {
        if (!component) {
          const result = builder((callback) => instance.rerender(callback));
          if (Array.isArray(result)) {
            isArrayComponent = true;
            component = [];
            materializeArray(result);
          } else {
            component = result;
          }
        }

        return component;
      },

      rerender(callback) {
        // Apply an optional state mutation before constructing the next tree.
        if (typeof callback === "function") {
          callback();
        }

        if (!component) {
          return component;
        }

        const next = builder((nextCallback) => instance.rerender(nextCallback));

        if (isArrayComponent || Array.isArray(next) || Array.isArray(component)) {
          isArrayComponent = true;
          materializeArray(next);
          return component;
        }

        if (component.node && component.node === next.node) {
          // elementBuilder already synchronized this existing root in place.
          component.struct = next.struct;
          component._attachedEvents = next._attachedEvents;
          return component;
        }

        if (component.struct.tag === next.struct.tag) {
          component._patchFrom(next);
        } else {
          const nextNode = next.toNode();
          if (component.node?.parentNode) {
            component.node.parentNode.replaceChild(nextNode, component.node);
          }
          // Keep the returned element identity stable so external references and
          // any attached .rerender() continue to target the live component root.
          component.node = nextNode;
          component.struct = next.struct;
          component._attachedEvents = next._attachedEvents || {};
          attachedEventsByNode.set(component.node, component._attachedEvents);
        }

        return component;
      },
    });

    const renderedElement = instance.render();

    Object.defineProperty(renderedElement, "rerender", {
      value: instance.rerender,
      configurable: true,
      writable: true,
    });

    return renderedElement;
  }

  // Public helper for creating a stateful component instance. (use for later as a library)
  function componentBuilder(builder) {
    return new ComponentBuilder(builder);
  }

  // End of the existing ElementBuilder / ComponentBuilder engine.

  function defineOn(proto, name, fn) {
    if (!proto[name]) {
      Object.defineProperty(proto, name, {
        value: fn,
        writable: false,
        configurable: true,
      });
    }
  }

  defineOn(DocumentFragment.prototype, "setChildren", function(...children) {
    return asFragmentChildren(children);
  });

  defineOn(DocumentFragment.prototype, "setText", function(text) {
    return asFragmentChildren([text]);
  });

  defineOn(Element.prototype, "setAttributes", function(attrs = {}) {
    return new ElementBuilder(this).setAttributes(attrs);
  });

  defineOn(Element.prototype, "setStyles", function(styles = {}) {
    return new ElementBuilder(this).setStyles(styles);
  });

  defineOn(Element.prototype, "setEvents", function(events = {}) {
    return new ElementBuilder(this).setEvents(events);
  });

  defineOn(Element.prototype, "setChildren", function(...children) {
    return new ElementBuilder(this).setChildren(...children);
  });

  defineOn(Element.prototype, "setText", function(text) {
    return new ElementBuilder(this).setText(text);
  });

  defineOn(Document.prototype, "createComponent", function(builder) {
    return new ComponentBuilder(builder);
  });

  // Fragment-producing APIs (JSX <></>, .fragment, createDocumentFragment with
  // children) return a flat child array. Use <fragment> or
  // document.createElement("fragment") for a wrapper element.
  Document.prototype.createDocumentFragment = function(...children) {
    if (children.length === 0) {
      return asFragmentChildren([]);
    }

    // Support JSX pragma form: (props/null, ...children)
    if (children.length > 1 && (children[0] == null || typeof children[0] === "object") && !Array.isArray(children[0]) && !(children[0] instanceof ElementBuilder) && children[0]?.nodeType == null) {
      return asFragmentChildren(children.slice(1));
    }

    return asFragmentChildren(children);
  };

  const originalCreateElement = Document.prototype.createElement;

  Document.prototype.createElement = function(tagName, options, ...rest) {
    // Custom component function (used by JSX pragmas).
    if (typeof tagName === "function") {
      return elementBuilder(tagName, options, ...rest);
    }

    // Adopt an existing element node.
    if (tagName && tagName.nodeType === 1) {
      return elementBuilder(tagName, options, ...rest);
    }

    // Treat plain option objects as builder props, but preserve native { is: ... }.
    if (options && typeof options === "object" && !("is" in options)) {
      return elementBuilder(tagName, options, ...rest);
    }

    // JSX without props passes (tag, null, ...children).
    if (rest.length > 0) {
      return elementBuilder(tagName, options, ...rest);
    }

    return originalCreateElement.call(this, tagName, options, ...rest);
  };

  // Explicit hydration: attach to server-rendered DOM without destroying
  // unspecified existing children. Use document.hydrateElement() when you want
  // to keep server markup that is not described in the virtual tree.
  Document.prototype.hydrateElement = function(node, props, ...children) {
    if (!node || node.nodeType !== 1) {
      throw new TypeError(
        "document.hydrateElement requires an existing element node as the first argument."
      );
    }

    const element = adoptElement(node);
    const elementKey = applyElementProps(element, props);
    element.struct.key = elementKey;
    persistElementKey(element.node, elementKey);

    // Hydration mode: attach to existing server markup, keep unspecified children.
    if (children.length) {
      element._attachChildren(children);
    }

    return element;
  };
})(Document, document, DocumentFragment);