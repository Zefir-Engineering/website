$(function () {
  $("a[id^='seller_form']").on('click', (e) => {
    // landing.js builds the hand-off so the tracking parameters are assembled in
    // one place. If it failed to load, still send the seller to the form.
    if (typeof window.zefirRedirectToSellerLeadForm === "function") {
      window.zefirRedirectToSellerLeadForm();
    } else {
      window.location.pathname = "/offre/demande/v2";
    }

    return false;
  });
});
