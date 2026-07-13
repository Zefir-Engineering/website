/**
 * Called once the Google Maps API is loaded, via the `callback=` param of the
 * script tag embedded in the Webflow pages.
 *
 * The pages reference it under three different names: `initGoogleMap`
 * (pre-2025 pages, id-based markup), `initGoogleMapV2` (2025 pages,
 * class-based markup) and `initAutocomplete` (legacy paris-v2/v3 pages).
 * Some pages point to the callback that doesn't match their markup, so a
 * single init handles every known markup regardless of the name used;
 * initAutoComplete no-ops on inputs that aren't on the page, and only one
 * callback ever fires per page so nothing is initialized twice.
 */
function initGoogleMapAll() {
  initAutoComplete($("#autocomplete"));
  initAutoComplete($("#autocomplete_2"));
  initAutoComplete($("#autocomplete_3"));

  $(".seller-lead-form-cta").each(function () {
    initAutoComplete($(this).find(".seller-lead-form-cta-input"));
  });
}

window.initGoogleMap = initGoogleMapAll;
window.initGoogleMapV2 = initGoogleMapAll;
window.initAutocomplete = initGoogleMapAll;

// used by the marketing team for analytics and AB testing, to track which page,
// ad or marketing pitch was presented to the seller initially
function storeDataForProductPitchABTesting() {
  const path = location.pathname.toLowerCase();

  const productPitches = [
    [/\/(lp\/|)max($|\/.*)/, "MAX"],
    [/\/(lp\/|)cover($|\/.*)/, "COVER"],
    [/\/(lp\/|)vendre(-|\/).+/, "COVER"],
    [/\/.*/, "NONE"],
  ];
  localStorage.setItem(
    "productPitch",
    productPitches.find((v) => v[0].test(path))[1]
  );
}

let showError = true;
function displayError() {
  if (showError) {
    showError = false;
    alert("Merci de préciser votre numéro de rue.");
    setTimeout(() => (showError = true), 1000);
  }
}

// Degraded mode: when Google Places can't resolve the address,
// we still send the seller to the SLF with their raw input
// so its manual fallback form can take over, prefilled.
// Structured cookies left by an earlier Google selection are expired,
// otherwise the SLF would prefer them over the fresher raw input.
function storeRawAddressAndRedirect(value) {
  Object.keys(componentForm).forEach(function (name) {
    document.cookie = name + "=;path=/;expires=Thu, 01 Jan 1970 00:00:00 GMT";
  });
  document.cookie = "raw_address=" + encodeURIComponent(value) + ";path=/";
  window.location.pathname = "/offre/demande/v2";
}

function useFirstPrediction($input) {
  const value = $input.val();
  if (value === "") {
    return;
  }

  try {
    const service = new google.maps.places.AutocompleteService();

    if (!value.match(/^\d/)) {
      displayError();
      return;
    }

    service.getPlacePredictions(
      { input: value, componentRestrictions: { country: "fr" } },
      function (predictions, status) {
        // predictions is null both when the API fails AND when nothing matches
        // (ZERO_RESULTS); only the former means Google Places is unavailable.
        if (!predictions || predictions.length === 0) {
          if (status && status !== "ZERO_RESULTS") {
            storeRawAddressAndRedirect(value);
          }
          return;
        }

        $input.val(predictions[0].description);

        const geocoder = new google.maps.Geocoder();
        geocoder
          .geocode({ placeId: predictions[0].place_id })
          .then((response) => {
            createCookieAndRedirect(response.results[0]);
          })
          .catch(function () {
            // Geocoding can be down while Places is up: degrade the same way.
            storeRawAddressAndRedirect(value);
          });
      }
    );
  } catch (e) {
    storeRawAddressAndRedirect(value);
    return;
  }
}

function initAutoComplete($input) {
  if (!$input.length) {
    return;
  }

  // Create the autocomplete object, restricting the search predictions to
  // adresses and France.
  // Address must start with a number to start Autocomplete

  var options = {
    types: ["address"],
    componentRestrictions: { country: "fr" },
  };

  const autocomplete = new google.maps.places.Autocomplete($input[0], options);

  // Avoid paying for data that you don't need by restricting the set of
  // place fields that are returned to just the address components.
  autocomplete.setFields(["address_component"]);

  // When the user selects an address from the drop-down, save the
  // address fields in local storage.
  autocomplete.addListener("place_changed", function () {
    if ($input.val().match(/^\d/)) {
      const place = autocomplete.getPlace();

      if (typeof place.address_components !== "undefined") {
        createCookieAndRedirect(place);
      }
    } else {
      displayError();
    }
  });
}

function bindSubmit($input, $button) {
  if (!$input.length || !$button.length) {
    return;
  }

  $button.on("click", function () {
    useFirstPrediction($input);
    return false;
  });

  $input.keypress(function (evt) {
    if (evt.which == 13) {
      useFirstPrediction($input);
      return false;
    }
  });
}

// Submit handlers are bound as soon as the DOM is ready — NOT from the Google
// Maps `callback=` — so the CTA keeps working when the Google script fails to
// load and useFirstPrediction can degrade to the raw-address redirect.
$(function () {
  bindSubmit($("#autocomplete"), $("#goingnext"));
  bindSubmit($("#autocomplete_2"), $("#goingnext-2"));
  bindSubmit($("#autocomplete_3"), $("#goingnext-3"));

  $(".seller-lead-form-cta").each(function () {
    const $this = $(this);

    bindSubmit(
      $this.find(".seller-lead-form-cta-input"),
      $this.find(".seller-lead-form-cta-button")
    );
  });

  storeDataForProductPitchABTesting();
});

var componentForm = {
  street_number: "short_name",
  route: "long_name",
  locality: "long_name",
  administrative_area_level_1: "short_name",
  country: "long_name",
  postal_code: "short_name",
};

function createCookieAndRedirect(place) {
  // Get each component of the address from the place details,
  // and then fill-in the corresponding field on the cookie.
  for (var i = 0; i < place.address_components.length; i++) {
    var addressType = place.address_components[i].types[0];
    if (componentForm[addressType]) {
      if (i == 0 && place.address_components[0].types[0] != "street_number") {
        var addressType_1 = "street_number";
        var val_1 = "1";

        var path = "path=/";
        var homecookie = addressType_1 + "=" + val_1;

        document.cookie = homecookie + ";" + path;

        var addressType_2 = addressType;
        var val_2 = encodeURIComponent(
          place.address_components[i][componentForm[addressType]]
        );

        var path = "path=/";
        var homecookie = addressType_2 + "=" + val_2;

        document.cookie = homecookie + ";" + path;
      } else {
        var val = encodeURIComponent(
          place.address_components[i][componentForm[addressType]]
        );
        var homecookie = addressType + "=" + val;
        var path = "path=/";

        document.cookie = homecookie + ";" + path;
      }
    }
  }

  // A trusted Google selection supersedes any raw address left by a previous degraded-mode submit.
  document.cookie = "raw_address=;path=/;expires=Thu, 01 Jan 1970 00:00:00 GMT";

  window.location.pathname = "/offre/demande/v2";
}
