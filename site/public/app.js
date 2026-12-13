// Used by unlock.html and download.html only.
(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }

  // Ask the server for the zip with this key. Resolves to { ok, message }.
  async function fetchPack(key) {
    var res;
    try {
      res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: key })
      });
    } catch (e) {
      return { ok: false, message: "We could not reach the server. Check your connection and try again." };
    }
    if (!res.ok) {
      try {
        var data = await res.json();
        return { ok: false, message: data.message || "Something went wrong. Please try again." };
      } catch (e) {
        return { ok: false, message: "Something went wrong. Please try again." };
      }
    }
    var blob = await res.blob();
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "reelzy-pack.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    return { ok: true, message: "Your download has started." };
  }

  function setError(el, message) {
    el.textContent = message;
    el.classList.add("error");
  }

  function initDownload() {
    var form = $("form"), input = $("key"), message = $("message"), go = $("go");
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      message.classList.remove("error");
      message.textContent = "Checking your key...";
      go.disabled = true;
      var result = await fetchPack(input.value.trim());
      go.disabled = false;
      if (result.ok) message.textContent = result.message;
      else setError(message, result.message);
    });
  }

  function initUnlock() {
    var params = new URLSearchParams(window.location.search);
    var paymentId = params.get("payment_id");
    var title = $("title"), status = $("status");

    // The return address can carry the buyer's email and key. Keep only the payment id in the address bar.
    if (paymentId && window.history && history.replaceState) {
      history.replaceState(null, "", window.location.pathname + "?payment_id=" + encodeURIComponent(paymentId));
    }

    function fail(message) {
      title.textContent = "Something went wrong";
      setError(status, message);
    }

    if (!paymentId) {
      fail("This page needs the link you get after paying. Check your receipt email for your key.");
      return;
    }

    function show(data) {
      title.textContent = "Your reelzy key";
      status.hidden = true;
      $("key").textContent = data.key;
      $("result").hidden = false;
      if (data.packAvailable) {
        $("ready").hidden = false;
        $("download").addEventListener("click", async function () {
          var msg = $("download-message");
          msg.classList.remove("error");
          msg.textContent = "Preparing your download...";
          var result = await fetchPack(data.key);
          if (result.ok) msg.textContent = result.message;
          else setError(msg, result.message);
        });
      } else {
        $("held").hidden = false;
      }
      $("copy").addEventListener("click", async function () {
        var copied = $("copied");
        try {
          await navigator.clipboard.writeText(data.key);
          copied.textContent = "Copied";
        } catch (e) {
          var range = document.createRange();
          range.selectNodeContents($("key"));
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          copied.textContent = "Press Ctrl+C or Cmd+C to copy";
        }
      });
    }

    var started = Date.now();
    async function poll() {
      var data;
      try {
        var res = await fetch("/api/unlock?payment_id=" + encodeURIComponent(paymentId));
        data = await res.json();
      } catch (e) {
        data = { status: "pending" };
      }
      if (data.status === "ok") return show(data);
      if (data.status === "error") return fail(data.message || "Something went wrong.");
      if (Date.now() - started >= 30000) {
        title.textContent = "Still waiting";
        status.textContent = "Your payment is taking longer than usual. Reload this page in a minute. We are also emailing your key.";
        return;
      }
      setTimeout(poll, 2000);
    }
    poll();
  }

  var page = document.body.getAttribute("data-page");
  if (page === "download") initDownload();
  if (page === "unlock") initUnlock();
})();
