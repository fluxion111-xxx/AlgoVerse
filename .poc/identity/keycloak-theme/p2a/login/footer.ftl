<#-- Reuse the parent login/register forms and passwordVisibility.js unchanged. -->
<#macro content>
  <a class="av-auth-close" href="${properties.algoverseHome}/?auth=guest" aria-label="${msg('algoverseClose')}"><span aria-hidden="true"></span></a>
  <div class="av-auth-brand" lang="en">ALGOVERSE</div>
  <p class="av-auth-subtitle">${msg("algoverseSubtitle")}</p>
  <div class="av-auth-footer"><a href="${properties.algoverseHome}/?auth=guest">${msg("algoverseGuest")} <span aria-hidden="true">→</span></a></div>
</#macro>
