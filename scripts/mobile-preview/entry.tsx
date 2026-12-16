import React from 'react';
import {createRoot} from 'react-dom/client';
import {Alert} from 'react-native';
import App from '../../mobile/App';
Alert.alert=(title,message,actions)=>{if(actions?.length){if(confirm([title,message].filter(Boolean).join('\n')))actions.at(-1)?.onPress?.()}else alert([title,message].filter(Boolean).join('\n'))};
createRoot(document.querySelector('#root')).render(<App/>)
