(() => {
  "use strict";

  /*
   * Casio fx-991ES PLUS-inspired calculator engine
   * - SHIFT: press once, then press a key with a yellow legend.
   * - ALPHA: press once, then press a key with a red/variable legend.
   * - Each modifier is consumed by the next key.
   */

  const $ = (id) => document.getElementById(id);

  const expressionEl = $("expression");
  const resultEl = $("result");
  const angleEl = $("angleIndicator");
  const shiftEl = $("shiftIndicator");
  const alphaEl = $("alphaIndicator");
  const memoryEl = $("memoryIndicator");
  const historyList = $("historyList");
  const toastEl = $("toast");

  let expression = "";
  let answer = 0;
  let memory = 0;
  let angle = "DEG";
  let shiftActive = false;
  let alphaActive = false;
  let poweredOn = true;
  let justEvaluated = false;
  let hyperbolicMode = false;
  let inverseHyperbolicMode = false;
  const variables = { a: 0, b: 0, c: 0, d: 0, e: Math.E, f: 0, x: 0, y: 0, m: 0 };
  let history = [];

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toastEl.classList.remove("show"), 1900);
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) throw new Error("Math error");
    if (Math.abs(value) < 1e-12) value = 0;
    return Number(value.toPrecision(12)).toString();
  }

  function updateModifierButtons() {
    const shiftButton = document.querySelector(".nav-key.shift");
    const alphaButton = document.querySelector(".nav-key.alpha");

    if (shiftButton) {
      shiftButton.classList.toggle("active", shiftActive);
      shiftButton.setAttribute("aria-pressed", String(shiftActive));
    }
    if (alphaButton) {
      alphaButton.classList.toggle("active", alphaActive);
      alphaButton.setAttribute("aria-pressed", String(alphaActive));
    }
  }

  function render(preview = true) {
    updateModifierButtons();

    if (!poweredOn) {
      expressionEl.textContent = "";
      resultEl.textContent = "";
      if (angleEl) angleEl.textContent = "";
      if (shiftEl) shiftEl.textContent = "";
      if (alphaEl) alphaEl.textContent = "";
      if (memoryEl) memoryEl.textContent = "";
      return;
    }

    expressionEl.textContent = expression || "0";
    if (angleEl) angleEl.textContent = angle;
    if (shiftEl) shiftEl.textContent = shiftActive ? "SHIFT" : "";
    if (alphaEl) alphaEl.textContent = alphaActive ? "A" : "";
    if (memoryEl) memoryEl.textContent = memory !== 0 ? "M" : "";

    if (!expression) {
      resultEl.textContent = "0";
      return;
    }

    if (preview) {
      try {
        resultEl.textContent = formatNumber(evaluate(expression));
      } catch (_) {
        resultEl.textContent = "";
      }
    }
  }

  function tokenize(input) {
    const source = input
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/π/g, "pi");

    const tokens = [];
    let index = 0;

    while (index < source.length) {
      const char = source[index];

      if (/\s/.test(char)) {
        index++;
        continue;
      }

      const numberMatch = source.slice(index).match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
      if (numberMatch) {
        tokens.push({ type: "number", value: Number(numberMatch[0]) });
        index += numberMatch[0].length;
        continue;
      }

      const identifierMatch = source.slice(index).match(/^[a-zA-Z]+/);
      if (identifierMatch) {
        tokens.push({ type: "identifier", value: identifierMatch[0].toLowerCase() });
        index += identifierMatch[0].length;
        continue;
      }

      if ("+-*/^()%!".includes(char)) {
        tokens.push({ type: char, value: char });
        index++;
        continue;
      }

      throw new Error("Invalid character in expression");
    }

    return tokens;
  }

  function factorial(value) {
    if (value < 0 || !Number.isInteger(value) || value > 170) {
      throw new Error("Factorial requires an integer from 0 to 170");
    }
    let result = 1;
    for (let i = 2; i <= value; i++) result *= i;
    return result;
  }

  function evaluate(input) {
    const tokens = tokenize(input);
    let position = 0;

    const peek = () => tokens[position];
    const take = () => tokens[position++];

    const toRadians = (value) => angle === "DEG" ? value * Math.PI / 180 : value;
    const fromRadians = (value) => angle === "DEG" ? value * 180 / Math.PI : value;

    function parsePrimary() {
      const token = take();
      if (!token) throw new Error("Incomplete expression");

      if (token.type === "number") return token.value;

      if (token.type === "+") return parseUnary();
      if (token.type === "-") return -parseUnary();

      if (token.type === "(") {
        const value = parseAddSubtract();
        if (!peek() || take().type !== ")") throw new Error("Missing closing parenthesis");
        return value;
      }

      if (token.type === "identifier") {
        const name = token.value;

        if (name === "pi") return Math.PI;
        if (name === "ans") return answer;
        if (Object.prototype.hasOwnProperty.call(variables, name) && (!peek() || peek().type !== "(")) {
          return variables[name];
        }

        if (!peek() || take().type !== "(") {
          throw new Error("Unknown variable or function: " + name);
        }

        const value = parseAddSubtract();
        if (!peek() || take().type !== ")") throw new Error("Missing closing parenthesis");

        switch (name) {
          case "sin": return Math.sin(toRadians(value));
          case "cos": return Math.cos(toRadians(value));
          case "tan": return Math.tan(toRadians(value));
          case "asin": return fromRadians(Math.asin(value));
          case "acos": return fromRadians(Math.acos(value));
          case "atan": return fromRadians(Math.atan(value));

          case "sinh": return Math.sinh(value);
          case "cosh": return Math.cosh(value);
          case "tanh": return Math.tanh(value);
          case "asinh": return Math.asinh(value);
          case "acosh": return Math.acosh(value);
          case "atanh": return Math.atanh(value);

          case "sqrt": return Math.sqrt(value);
          case "cbrt": return Math.cbrt(value);
          case "log": return Math.log10(value);
          case "ln": return Math.log(value);
          case "abs": return Math.abs(value);
          case "exp": return Math.exp(value);
          default: throw new Error("Unknown function: " + name);
        }
      }

      throw new Error("Unexpected input");
    }

    function parsePostfix() {
      let value = parsePrimary();
      while (peek() && (peek().type === "!" || peek().type === "%")) {
        const operator = take().type;
        value = operator === "!" ? factorial(value) : value / 100;
      }
      return value;
    }

    function parsePower() {
      let value = parsePostfix();
      if (peek() && peek().type === "^") {
        take();
        value = Math.pow(value, parseUnary());
      }
      return value;
    }

    function parseUnary() {
      return parsePower();
    }

    function parseMultiplyDivide() {
      let value = parseUnary();
      while (peek() && (peek().type === "*" || peek().type === "/")) {
        const operator = take().type;
        const right = parseUnary();
        if (operator === "/" && right === 0) throw new Error("Cannot divide by zero");
        value = operator === "*" ? value * right : value / right;
      }
      return value;
    }

    function parseAddSubtract() {
      let value = parseMultiplyDivide();
      while (peek() && (peek().type === "+" || peek().type === "-")) {
        const operator = take().type;
        const right = parseMultiplyDivide();
        value = operator === "+" ? value + right : value - right;
      }
      return value;
    }

    if (!tokens.length) return 0;
    const result = parseAddSubtract();
    if (position < tokens.length) throw new Error("Check the expression");
    return result;
  }

  function addHistory(originalExpression, value) {
    history.unshift({
      expression: originalExpression,
      result: formatNumber(value),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    history = history.slice(0, 40);
    renderHistory();
  }

  function renderHistory() {
    if (!historyList) return;

    historyList.innerHTML = "";
    if (!history.length) {
      historyList.innerHTML =
        '<div class="empty-history"><span class="history-symbol">↺</span><strong>No calculations yet</strong><span>Your calculations will appear here.</span></div>';
      return;
    }

    history.forEach((item) => {
      const card = document.createElement("div");
      card.className = "history-item";
      card.tabIndex = 0;

      const expressionNode = document.createElement("div");
      expressionNode.className = "history-expression";
      expressionNode.textContent = item.expression;

      const resultNode = document.createElement("div");
      resultNode.className = "history-result";
      resultNode.textContent = "= " + item.result;

      const timeNode = document.createElement("div");
      timeNode.className = "history-time";
      timeNode.textContent = item.time + " · Click to reuse";

      const reuse = () => {
        if (!poweredOn) powerOn();
        expression = item.result;
        justEvaluated = true;
        render();
        showToast("Previous result restored");
      };

      card.addEventListener("click", reuse);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          reuse();
        }
      });

      card.append(expressionNode, resultNode, timeNode);
      historyList.appendChild(card);
    });
  }

  function insertText(text) {
    if (!poweredOn) return;
    if (justEvaluated && /^[0-9.]$/.test(text)) expression = "";
    justEvaluated = false;
    expression += text;
    render();
  }

  function wrapCurrentExpression(functionName) {
    if (!poweredOn) return;
    const current = expression || "0";
    expression = functionName + "(" + current + ")";
    justEvaluated = false;
    render();
  }

  function calculate() {
    if (!poweredOn || !expression) return;

    try {
      const original = expression;
      const value = evaluate(expression);
      answer = value;
      resultEl.textContent = formatNumber(value);
      addHistory(original, value);
      expression = formatNumber(value);
      justEvaluated = true;
      render(false);
    } catch (error) {
      showToast(error.message || "Invalid calculation");
    }
  }

  function powerOff() {
    poweredOn = false;
    expression = "";
    shiftActive = false;
    alphaActive = false;
    hyperbolicMode = false;
    inverseHyperbolicMode = false;
    render();
    showToast("Calculator switched off");
  }

  function powerOn() {
    poweredOn = true;
    expression = "";
    shiftActive = false;
    alphaActive = false;
    justEvaluated = false;
    render();
    showToast("Calculator switched on");
  }

  function toggleShift() {
    if (!poweredOn) {
      showToast("Press ON first");
      return;
    }
    shiftActive = !shiftActive;
    alphaActive = false;
    render();
    if (shiftActive) showToast("SHIFT active — choose a yellow function");
  }

  function toggleAlpha() {
    if (!poweredOn) return;
    alphaActive = !alphaActive;
    shiftActive = false;
    render();
  }

  function consumeModifier() {
    shiftActive = false;
    alphaActive = false;
    render();
  }

  function executeNormalAction(action) {
    if (!poweredOn && action !== "on") return;

    if (/^\d$/.test(action) || action === ".") {
      insertText(action);
      return;
    }

    if (["+", "-", "*", "/", "^"].includes(action)) {
      justEvaluated = false;
      insertText(action);
      return;
    }

    switch (action) {
      case "toggle-shift":
        toggleShift();
        break;
      case "toggle-alpha":
        toggleAlpha();
        break;
      case "on":
        powerOn();
        break;
      case "clear":
        expression = "";
        justEvaluated = false;
        render();
        break;
      case "backspace":
        expression = expression.slice(0, -1);
        justEvaluated = false;
        render();
        break;
      case "equals":
      case "equal":
        calculate();
        break;

      case "sqrt": wrapCurrentExpression("sqrt"); break;
      case "square": insertText("^2"); break;
      case "power": insertText("^"); break;
      case "reciprocal":
        expression = "1/(" + (expression || "0") + ")";
        justEvaluated = false;
        render();
        break;
      case "log": wrapCurrentExpression("log"); break;
      case "ln": wrapCurrentExpression("ln"); break;
      case "sin":
        wrapCurrentExpression(inverseHyperbolicMode ? "asinh" : (hyperbolicMode ? "sinh" : "sin"));
        hyperbolicMode = false; inverseHyperbolicMode = false; break;
      case "cos":
        wrapCurrentExpression(inverseHyperbolicMode ? "acosh" : (hyperbolicMode ? "cosh" : "cos"));
        hyperbolicMode = false; inverseHyperbolicMode = false; break;
      case "tan":
        wrapCurrentExpression(inverseHyperbolicMode ? "atanh" : (hyperbolicMode ? "tanh" : "tan"));
        hyperbolicMode = false; inverseHyperbolicMode = false; break;
      case "hyp":
        hyperbolicMode = true;
        inverseHyperbolicMode = false;
        showToast("HYP active: next sin, cos or tan uses hyperbolic function");
        break;
      case "negate":
        expression = "-(" + (expression || "0") + ")";
        justEvaluated = false;
        render();
        break;
      case "degree":
        showToast("DMS conversion is not implemented yet");
        break;
      case "pi": insertText("pi"); break;
      case "Ans": insertText("Ans"); break;
      case "left-paren": insertText("("); break;
      case "right-paren": insertText(")"); break;
      case "sci": insertText("*10^"); break;
      case "exp10": insertText("*10^"); break;
      case "fraction": enterFraction(); break;
      case "memory-recall": insertText(formatNumber(memory)); break;
      case "memory-plus":
        try {
          memory += evaluate(expression || "0");
          render();
          showToast("Value added to memory");
        } catch (error) {
          showToast(error.message);
        }
        break;
      case "mode":
        showToast("COMP mode · use DRG to switch DEG/RAD");
        break;
      case "toggle-angle":
        angle = angle === "DEG" ? "RAD" : "DEG";
        render();
        showToast("Angle mode: " + angle);
        break;
      case "cursor-up":
      case "cursor-down":
      case "cursor-left":
      case "cursor-right":
        showToast("Cursor navigation will be added in the next input-editor update");
        break;
      case "cursor-center":
        showToast("Select an operation using the keypad");
        break;
      case "a": case "b": case "c": case "d": case "e": case "f": case "x": case "y": case "m":
        insertText(action);
        break;
      default:
        showToast("This key is not assigned yet");
    }
  }

  function enterFraction() {
    const numerator = window.prompt("Enter numerator:", "1");
    if (numerator === null) return;
    const denominator = window.prompt("Enter denominator:", "2");
    if (denominator === null) return;

    const n = numerator.trim();
    const d = denominator.trim();
    if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(n) ||
        !/^-?(?:\d+\.?\d*|\.\d+)$/.test(d) ||
        Number(d) === 0) {
      showToast("Enter valid numbers; denominator cannot be zero");
      return;
    }

    insertText("(" + n + ")/(" + d + ")");
  }

  function toggleFractionDecimal() {
    if (!expression) {
      showToast("Enter a fraction or decimal first");
      return;
    }

    try {
      const value = evaluate(expression);
      const simpleFraction = expression.match(/^\(?(-?\d+(?:\.\d+)?)\)?\s*\/\s*\(?(-?\d+(?:\.\d+)?)\)?$/);

      if (simpleFraction) {
        expression = formatNumber(value);
        justEvaluated = true;
        render();
        return;
      }

      // Convert a decimal to a reduced fraction using a bounded continued fraction.
      const sign = value < 0 ? -1 : 1;
      let x = Math.abs(value);
      let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
      let bestNumerator = Math.round(x), bestDenominator = 1;

      for (let i = 0; i < 24; i++) {
        const a = Math.floor(x);
        const h = a * h1 + h2;
        const k = a * k1 + k2;
        if (k > 1000000) break;
        bestNumerator = h;
        bestDenominator = k;
        if (Math.abs(value - h / k) < 1e-10) break;
        h2 = h1; h1 = h; k2 = k1; k1 = k;
        const remainder = x - a;
        if (remainder < 1e-14) break;
        x = 1 / remainder;
      }

      expression = "(" + (sign * bestNumerator) + ")/(" + bestDenominator + ")";
      justEvaluated = false;
      render();
    } catch (error) {
      showToast(error.message || "Cannot convert this value");
    }
  }

  function executeShiftFunction(shiftAction) {
    if (!poweredOn) return;

    switch (shiftAction) {
      case "decimal":
        toggleFractionDecimal();
        break;
      case "factorial":
        insertText("!");
        break;
      case "cuberoot":
        wrapCurrentExpression("cbrt");
        break;
      case "cube":
        insertText("^3");
        break;
      case "root": {
        const degree = window.prompt("Enter root index (3 for cube root):", "3");
        if (degree === null) return;
        if (!/^(?:\d+\.?\d*|\.\d+)$/.test(degree.trim()) || Number(degree) === 0) {
          showToast("Root index must be a non-zero number");
          return;
        }
        expression = "(" + (expression || "0") + ")^(1/(" + degree.trim() + "))";
        justEvaluated = false;
        render();
        break;
      }
      case "tenpower":
        expression = "10^(" + (expression || "0") + ")";
        justEvaluated = false;
        render();
        break;
      case "exp":
        expression = "e^(" + (expression || "0") + ")";
        justEvaluated = false;
        render();
        break;
      case "abs":
        wrapCurrentExpression("abs");
        break;
      case "dms":
        showToast("DMS conversion is not implemented yet");
        break;
      case "inverse":
        inverseHyperbolicMode = true;
        hyperbolicMode = true;
        showToast("HYP⁻¹ active: next sin, cos or tan uses inverse hyperbolic function");
        break;
      case "asin":
      case "acos":
      case "atan":
        wrapCurrentExpression(shiftAction);
        break;
      case "e":
        insertText("e");
        break;
      case "history":
        showToast("Use the History panel to restore a previous result");
        break;
      case "engineering":
        showToast("Engineering notation is not implemented yet");
        break;
      case "comma":
        insertText(",");
        break;
      case "semicolon":
        insertText(";");
        break;
      case "off":
        powerOff();
        break;
      default:
        showToast("This yellow SHIFT function is not implemented yet");
    }
  }

  function executeAlphaFunction(alphaAction) {
    const variable = String(alphaAction).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(variables, variable)) {
      insertText(variable);
    } else {
      showToast("This ALPHA key has no variable assigned");
    }
  }

  function handleKeyPress(button) {
    const baseAction = button.dataset.action;
    if (!baseAction) return;

    // ON always wakes the calculator, even while the display is off.
    if (baseAction === "on") {
      powerOn();
      return;
    }

    if (!poweredOn) return;

    // SHIFT and ALPHA buttons arm the modifier; they do not consume it.
    if (baseAction === "toggle-shift") {
      toggleShift();
      return;
    }
    if (baseAction === "toggle-alpha") {
      toggleAlpha();
      return;
    }

    // A yellow legend takes priority when SHIFT is active.
    if (shiftActive) {
      const yellowAction = button.dataset.shift;
      consumeModifier();

      if (yellowAction) {
        executeShiftFunction(yellowAction);
      } else {
        // A key without a yellow legend behaves normally after SHIFT is cleared.
        executeNormalAction(baseAction);
      }
      return;
    }

    // ALPHA uses the red/variable legend, if this key has one.
    if (alphaActive) {
      const redAction = button.dataset.alpha;
      consumeModifier();

      if (redAction) {
        executeAlphaFunction(redAction);
      } else {
        executeNormalAction(baseAction);
      }
      return;
    }

    executeNormalAction(baseAction);
  }

  // Bind directly to each calculator key. This avoids missed clicks caused by
  // event delegation or clicks on nested labels/spans inside a key.
  document.querySelectorAll("button[data-action]").forEach((button) => {
    button.type = "button";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      handleKeyPress(button);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    if (/^\d$/.test(event.key) || [".", "+", "-", "*", "/", "(", ")", "^", "%"].includes(event.key)) {
      event.preventDefault();
      if (poweredOn) insertText(event.key);
      return;
    }

    if (event.key === "Enter" || event.key === "=") {
      event.preventDefault();
      if (poweredOn) calculate();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      if (poweredOn) executeNormalAction("backspace");
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (poweredOn) executeNormalAction("clear");
    }
  });

  if ($("clearHistory")) {
    $("clearHistory").addEventListener("click", () => {
      history = [];
      renderHistory();
      showToast("History cleared");
    });
  }

  render();
  renderHistory();
})();
