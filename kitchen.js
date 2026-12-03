(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const bins = [...document.querySelectorAll("[data-food]")];
  const foods = bins.map(button => button.dataset.food);
  const labels = Object.fromEntries(bins.map(button => [button.dataset.food, button.querySelector("span").textContent]));
  const pies = [
    { name: "Pepperoni", layers: ["dough", "tomato", "mozz", "pep"], bake: [4, 3.2], pull: 3.6 },
    { name: "Classic cheese", layers: ["dough", "tomato", "mozz"], bake: [3.6, 3], pull: 3.6 },
    { name: "Garden veggie", layers: ["dough", "tomato", "mozz", "veg"], bake: [4.2, 3.4], pull: 3.4 },
    { name: "Garlic white", layers: ["dough", "garlic", "mozz"], bake: [3.4, 2.8], pull: 3.6 }
  ];
  const customers = ["Jo", "Luca", "Mae", "Frankie"];
  const cheeseSpots = [[13,11,19],[43,8,-10],[65,25,26],[9,39,-28],[37,32,36],[29,59,14],[58,54,18],[45,74,6]];
  const toppingSpots = [[27,8,17],[57,18,-22],[11,38,38],[42,41,-15],[69,48,44],[25,66,24],[53,74,-38]];
  const turnWindow = 3;
  const currency = cents => "$" + (cents / 100).toFixed(2);
  const ticketNumber = index => String(index + 1).padStart(3, "0");
  let orders, ticket, total, cleanServes, streak, layers, mode, bakedPie, side, degrees;
  let elapsed, since, frame, lastStage, gesture = null;
  let remakes, pullQuality, feedback, servedTip;

  function shuffled(items) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function newShift(first = false) {
    orders = first ? [pies[0], ...shuffled(pies.slice(1))] : shuffled(pies);
    ticket = total = cleanServes = streak = 0;
    $("shift-tag").textContent = "On shift";
    printTicket();
  }

  function printTicket() {
    const order = orders[ticket];
    $("count").textContent = String(ticket + 1).padStart(2, "0") + " / 04";
    $("ticket-no").textContent = "#" + ticketNumber(ticket);
    $("order-name").textContent = order.name;
    $("customer").textContent = customers[ticket];
    $("order-items").replaceChildren(...order.layers.map(food => {
      const item = document.createElement("li");
      item.textContent = labels[food];
      return item;
    }));
    $("receipt").classList.remove("print");
    void $("receipt").offsetWidth;
    $("receipt").classList.add("print");
    remakes = 0;
    resetPeel("Start with the dough.");
  }

  function resetPeel(message) {
    mode = "prep";
    layers = [];
    bakedPie = null;
    side = degrees = elapsed = 0;
    since = gesture = null;
    lastStage = "";
    feedback = message;
    render();
  }

  function assembledPie() {
    return pies.find(pie => pie.layers.length === layers.length && pie.layers.every((food, i) => layers[i] === food));
  }

  function add(food) {
    if (mode !== "prep") return;
    if (layers.includes(food)) feedback = labels[food] + " is already on the peel.";
    else if (!layers.length && food !== "dough") feedback = "Lay down the dough first.";
    else if (layers.length === 1 && !["tomato", "garlic"].includes(food)) feedback = "Spread one sauce before the cheese.";
    else if (layers.length >= 2 && ["tomato", "garlic"].includes(food)) feedback = "One sauce per pie. Undo to change it.";
    else if (!layers.includes("mozz") && ["pep", "veg"].includes(food)) feedback = "Add mozzarella before the topping.";
    else if (layers.includes("garlic") && ["pep", "veg"].includes(food)) feedback = "The garlic white takes mozzarella only.";
    else if (layers.some(layer => layer === "veg" || layer === "pep")) feedback = "One topping per pie. Undo to swap it.";
    else {
      layers.push(food);
      const pie = assembledPie();
      feedback = pie ? pie.name + " on the peel." : food === "dough" ? "Choose a sauce from the ticket." : "Add the mozzarella.";
    }
    render();
  }

  function undo() {
    if (mode !== "prep" || !layers.length) return;
    feedback = labels[layers.pop()] + " lifted from the peel.";
    render();
  }

  function time(now = performance.now()) {
    return elapsed + (since === null ? 0 : (now - since) / 1000);
  }

  function windowLength() { return side === 0 ? turnWindow : bakedPie.pull; }
  function stage(seconds) {
    if (seconds < bakedPie.bake[side]) return "heating";
    return seconds < bakedPie.bake[side] + windowLength() ? "window" : "burnt";
  }

  function schedule() {
    cancelAnimationFrame(frame);
    if (mode === "oven" && since !== null) frame = requestAnimationFrame(tick);
  }

  function tick() {
    if (mode !== "oven") return;
    const seconds = time();
    const current = stage(seconds);
    if (current === "burnt") {
      mode = "burnt";
      since = gesture = null;
      feedback = side === 0 ? "The back crust scorched before the turn." : "Too long on the stone. Fire a fresh pie.";
      render();
      return;
    }
    if (current !== lastStage) {
      lastStage = current;
      feedback = current === "window"
        ? side === 0 ? "Brown rim! Tap Turn four times or sweep a half circle." : "Golden edge. Plate it now!"
        : side === 0 ? "When the back rim browns, turn the pie in four taps." : "Let the pale half blister.";
      render();
    }
    const wait = bakedPie.bake[side];
    const progress = Math.min(1, seconds / wait);
    const glaze = "rgba(125,64,15," + (progress * .6).toFixed(2) + ")";
    $("pie").style.setProperty(side === 0 ? "--far" : "--near", glaze);
    $("needle").style.left = (100 * seconds / (wait + windowLength())) + "%";
    schedule();
  }

  function loadOven() {
    if (mode !== "prep" || !assembledPie()) return;
    bakedPie = assembledPie();
    mode = "oven";
    since = performance.now();
    lastStage = "";
    tick();
  }

  function turn(change) {
    if (mode !== "oven" || side !== 0 || stage(time()) !== "window") return;
    degrees += change;
    if (Math.abs(degrees) >= 140) {
      degrees = 180;
      side = 1;
      elapsed = 0;
      since = performance.now();
      lastStage = "";
      gesture = null;
      tick();
    } else {
      const steps = Math.floor(Math.abs(degrees) / 45);
      feedback = "Keep turning · " + steps + " of 4 steps.";
      render();
    }
  }

  function plate() {
    if (mode !== "oven" || side !== 1) return;
    const seconds = time();
    if (stage(seconds) !== "window") return;
    const fraction = (seconds - bakedPie.bake[side]) / bakedPie.pull;
    pullQuality = fraction >= .25 && fraction <= .75 ? "Spot-on bake" : "Golden bake";
    mode = "plate";
    since = null;
    cancelAnimationFrame(frame);
    feedback = bakedPie.name + " is on the plate.";
    render();
  }

  function remake(reason) {
    remakes++;
    streak = 0;
    resetPeel(reason);
  }

  function serve() {
    if (mode !== "plate") return;
    if (bakedPie !== orders[ticket]) {
      remake("They ordered " + orders[ticket].name.toLowerCase() + ". Try this ticket again.");
      return;
    }
    if (!remakes) { cleanServes++; streak++; }
    servedTip = (pullQuality === "Spot-on bake" ? 300 : 200) + (remakes ? 0 : Math.min(3, streak - 1) * 50);
    total += servedTip;
    mode = ticket === orders.length - 1 ? "finished" : "served";
    feedback = mode === "finished"
      ? "Four served · " + cleanServes + "/4 first try · " + currency(total) + " in tips."
      : pullQuality + " · " + currency(servedTip) + " tip!";
    if (mode === "finished") $("shift-tag").textContent = "Shift complete";
    render();
  }

  function primary() {
    if ($("guide").open || document.hidden) return;
    switch (mode) {
      case "prep": loadOven(); break;
      case "oven": if (side === 0) turn(45); else plate(); break;
      case "plate": serve(); break;
      case "burnt": remake("Fresh peel. Rebuild the same order."); break;
      case "served": ticket++; printTicket(); break;
      case "finished": newShift(); break;
    }
  }

  function setAction(label, shortcut, enabled) {
    const button = $("action");
    button.textContent = label;
    if (shortcut) {
      const key = document.createElement("kbd");
      key.textContent = shortcut;
      key.setAttribute("aria-hidden", "true");
      button.append(" ", key);
    }
    button.disabled = !enabled;
  }

  function scatter(container, type, points) {
    container.replaceChildren(...points.map(([x, y, angle]) => {
      const piece = document.createElement("i");
      piece.className = type;
      piece.style.left = x + "%";
      piece.style.top = y + "%";
      piece.style.transform = "rotate(" + angle + "deg)";
      return piece;
    }));
  }

  function render() {
    const prep = mode === "prep";
    const oven = mode === "oven" || mode === "burnt";
    const served = mode === "served" || mode === "finished";
    const place = prep ? "prep" : oven ? "oven" : "plate";
    $("station").textContent = prep ? "Prep peel" : oven ? "Brick oven" : "Serving plate";
    $("station-count").textContent = "Station " + (prep ? 1 : oven ? 2 : 3) + " / 3";
    $("scene").dataset.place = place;
    $("ticket-mark").textContent = served ? "Served" : "Open";
    $("total").textContent = currency(total);
    [...$("order-items").children].forEach((item, i) => item.classList.toggle("added", layers.includes(orders[ticket].layers[i])));
    for (const bin of bins) {
      bin.disabled = !prep;
      bin.setAttribute("aria-pressed", String(layers.includes(bin.dataset.food)));
    }
    $("undo").disabled = !prep || !layers.length;
    const pie = $("pie");
    pie.hidden = !layers.length;
    pie.className = ["pie", ...layers, side || lastStage === "window" ? "melted" : "", mode === "burnt" ? "charred" : ""].join(" ");
    pie.style.setProperty("--turn", degrees + "deg");
    pie.style.setProperty("--crust", prep ? "#ead4a3" : "#dfb37e");
    pie.style.setProperty("--far", side ? "#b78b56" : "transparent");
    pie.style.setProperty("--near", place === "plate" ? "#bf985d" : "transparent");
    scatter(pie.querySelector(".cheese"), "", layers.includes("mozz") ? cheeseSpots : []);
    const topping = layers.find(food => food === "pep" || food === "veg");
    scatter(pie.querySelector(".toppings"), topping || "", topping ? toppingSpots : []);
    const description = layers.length ? layers.map(food => labels[food]).join(", ") : "No ingredients";
    $("scene").setAttribute("aria-label", $("station").textContent + ". " + description + ". " + feedback);
    $("cue").textContent = feedback;
    $("bake-meter").hidden = mode !== "oven";
    if (prep) {
      $("phase-label").textContent = "Assembly";
      setAction("Into the oven", "B", !!assembledPie());
    } else if (mode === "oven") {
      $("phase-label").textContent = side ? "Baking · second half" : "Baking · first half";
      $("meter-window").classList.toggle("finish", !!side);
      $("meter-window").style.left = 100 * bakedPie.bake[side] / (bakedPie.bake[side] + windowLength()) + "%";
      setAction(side ? "Plate pizza" : "Turn pie", side ? "P" : "R", lastStage === "window");
    } else if (mode === "burnt") {
      $("phase-label").textContent = "Burnt crust";
      setAction("Remake", "", true);
    } else if (served) {
      $("phase-label").textContent = mode === "finished" ? "Shift complete" : "Order served";
      setAction(mode === "finished" ? "Play again" : "Print next ticket", "", true);
    } else {
      $("phase-label").textContent = pullQuality;
      setAction("Serve pizza", "S", true);
    }
  }

  bins.forEach(button => button.addEventListener("click", () => add(button.dataset.food)));
  $("undo").addEventListener("click", undo);
  $("action").addEventListener("click", primary);
  document.addEventListener("keydown", event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || $("guide").open || document.hidden) return;
    const key = event.key.toLowerCase();
    if (/^[1-6]$/.test(key)) add(foods[Number(key) - 1]);
    else if (key === "b") loadOven();
    else if (key === "r") turn(45);
    else if (key === "p") plate();
    else if (key === "s") serve();
    else if (key === "backspace") undo();
    else return;
    event.preventDefault();
  });

  const scene = $("scene");
  // The oven owns this touch sequence, including its release after a completed turn.
  // Suppress native tap synthesis here so the next tap on the plate is independent.
  scene.addEventListener("touchstart", event => {
    if (mode === "oven") event.preventDefault();
  }, { passive: false });
  scene.addEventListener("pointerdown", event => {
    if (event.button !== 0 || gesture || mode !== "oven" || side || stage(time()) !== "window") return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, heading: null };
    scene.setPointerCapture(event.pointerId);
  });
  scene.addEventListener("pointermove", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (dx * dx + dy * dy < 16) return;
    const heading = Math.atan2(dy, dx), prior = gesture.heading;
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    gesture.heading = heading;
    if (prior === null) return;
    const change = Math.atan2(Math.sin(heading - prior), Math.cos(heading - prior));
    if (Math.abs(change) <= Math.PI / 2) turn(change * 180 / Math.PI);
  });
  scene.addEventListener("lostpointercapture", () => { gesture = null; });
  scene.addEventListener("pointercancel", () => { gesture = null; });

  function syncClock() {
    if (mode !== "oven") return;
    if (document.hidden || $("guide").open) {
      elapsed = time();
      since = gesture = null;
    } else if (since === null) {
      since = performance.now();
    }
    schedule();
  }
  document.addEventListener("visibilitychange", syncClock);
  $("help").addEventListener("click", () => {
    $("guide").showModal();
    syncClock();
  });
  function closeGuide() {
    $("guide").close();
    syncClock();
  }
  $("close-guide").addEventListener("click", closeGuide);
  $("guide").addEventListener("cancel", event => { event.preventDefault(); closeGuide(); });
  newShift(true);
})();
