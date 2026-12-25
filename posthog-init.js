/* PostHog for the portfolio and the replay pages.
   Fill in the two values below (your phc_ project key and your region host).
   Until the key is filled in, this file does nothing. */
(function () {
  var POSTHOG_KEY  = 'phc_Bc2RcNFmmYreEPGavs6shzMQLJjTBBpEJmNCHHisgypo';
  var POSTHOG_HOST = 'https://us.i.posthog.com'; // EU: https://eu.i.posthog.com

  /* Exclude your own visits: open <site>/#toggle-posthog once per browser. */
  var IGNORE = 'posthog-ignore';
  function ignored() { try { return localStorage.getItem(IGNORE) === '1'; } catch (e) { return false; } }
  if (location.hash === '#toggle-posthog') {
    try {
      if (ignored()) { localStorage.removeItem(IGNORE); alert('PostHog: your visits are tracked again.'); }
      else { localStorage.setItem(IGNORE, '1'); alert('PostHog: your visits in this browser are now excluded.'); }
    } catch (e) {}
    history.replaceState(null, '', location.pathname + location.search);
  }

  window.phCapture = function () {};
  if (!POSTHOG_KEY || POSTHOG_KEY.indexOf('phc_') !== 0 || POSTHOG_KEY.indexOf('PASTE') !== -1) return;
  if (ignored()) return;

  !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags on onFeatureFlags onSessionId identify reset get_distinct_id alias set_config opt_in_capturing opt_out_capturing has_opted_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    person_profiles: 'identified_only',
    capture_pageview: true,
    disable_session_recording: false,
    session_recording: {
      maskAllInputs: true,      /* contact form: name, email and message are never recorded */
      maskTextSelector: '.cv-form'
    }
  });

  /* The portfolio switches pages with #hash routes, which PostHog does not see as navigation. */
  window.addEventListener('hashchange', function () { posthog.capture('$pageview'); });

  window.phCapture = function (name, props) { posthog.capture(name, props || {}); };
})();
