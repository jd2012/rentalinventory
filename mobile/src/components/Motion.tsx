import {createContext, useContext, useEffect, useRef, useState, type ReactNode} from 'react';
import {AccessibilityInfo, Animated, Pressable as NativePressable, type PressableProps} from 'react-native';

const ReducedMotion = createContext(true);

export function MotionProvider({children}: {children: ReactNode}) {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let current = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      current = false;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (current) setReduced(value); }).catch(() => {});
    return () => { current = false; subscription.remove(); };
  }, []);
  return <ReducedMotion.Provider value={reduced}>{children}</ReducedMotion.Provider>;
}

export function Pressable({style, ...props}: PressableProps) {
  const reduced = useContext(ReducedMotion);
  return <NativePressable {...props} style={state => [
    typeof style === 'function' ? style(state) : style,
    !reduced && {transitionProperty:'transform', transitionDuration:100, transform:[{scale:state.pressed ? 0.96 : 1}]},
  ]}/>;
}

export function ScreenTransition({route, children, menu = false}: {route:string; children:ReactNode; menu?:boolean}) {
  const reduced = useContext(ReducedMotion);
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, {toValue:1, duration:160, useNativeDriver:true});
    animation.start();
    return () => animation.stop();
  }, [route, reduced, progress]);
  return <Animated.View style={[menu ? {maxHeight:'100%'} : {flex:1}, {opacity:progress,
    transform:[{translateY:progress.interpolate({inputRange:[0,1], outputRange:[menu ? -10 : 6,0]})},
      {translateX:progress.interpolate({inputRange:[0,1], outputRange:[menu ? 10 : 0,0]})}]}]}>{children}</Animated.View>;
}
