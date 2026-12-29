import "fast-text-encoding";
import './idiomaTela'; // antes das telas: liga português/inglês
import {createElement,useEffect,useState} from 'react';
import {registerRootComponent} from 'expo';
import App from './App';
import {idiomaAtual,ouvirIdioma} from './idiomaTela';
// Mudar o idioma redesenha o app inteiro.
function Raiz(){const [idioma,setIdioma]=useState(idiomaAtual());useEffect(()=>ouvirIdioma(()=>setIdioma(idiomaAtual())),[]);return createElement(App,{key:idioma})}
registerRootComponent(Raiz);
