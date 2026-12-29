// Sombra da PMI. No Android, sombra desfocada (ainda mais a interna) é redesenhada sobre a peça inteira e pesa muito
// em aparelho antigo: ali vale a sombra do próprio sistema (elevation), que não custa quase nada.
import {Platform,type ViewStyle} from 'react-native';
export function sombrear(css:string,altura=3):ViewStyle{return Platform.OS==='android'?{elevation:altura,shadowColor:'#1d6478'}:{boxShadow:css} as ViewStyle}
