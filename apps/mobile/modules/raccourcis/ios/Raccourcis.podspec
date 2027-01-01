Pod::Spec.new do |s|
  s.name           = 'Raccourcis'
  s.version        = '1.0.0'
  s.summary        = 'MENAO hors de MENAO : widget, bouton et Siri'
  s.description    = 'Relie l\'application à ses raccourcis : widget, bouton de l\'écran verrouillé, Siri.'
  s.license        = 'UNLICENSED'
  s.author         = 'MENAO'
  s.homepage       = 'https://menao.fr'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
