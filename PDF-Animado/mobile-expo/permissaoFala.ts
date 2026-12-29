// Microfone ou reconhecimento de fala recusado: leva a pessoa direto aos Ajustes do aparelho.
import {Alert,Linking} from 'react-native';
export function avisarFalaBloqueada(perm:{canAskAgain?:boolean}){
 if(perm.canAskAgain)return;
 Alert.alert('Permissão bloqueada','Libere o microfone e o reconhecimento de fala para a PMI nos Ajustes do aparelho.',[{text:'Agora não',style:'cancel'},{text:'Abrir Ajustes',onPress:()=>void Linking.openSettings()}]);
}
