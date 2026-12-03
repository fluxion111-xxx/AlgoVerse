import type { NativeCase } from "./nativeCaseLibrary";

const exercises = [
  ["additive-periods","周期分量可否相加","Additive versus interacting periodic components","切换两个正弦特征。检查条纹叠加。","Add sine features and look for independent periodic effects.","平面上包含两个独立频率。","The response combines two independent univariate waves.","linear","sinX"],
  ["diagonal-frequency","对角频率的坐标表达","Oblique frequency and coordinate features","只用横向正弦。找无法贴合的方向。","Use the horizontal sine feature and inspect mismatch along diagonals.","周期沿斜轴变化。","The periodic coordinate is oblique to both input axes.","tanh","sinX"],
  ["log-response","对数增益的边际递减","Logarithmic sensor gain","比较小输入和大输入斜率。","Compare slopes at low and high inputs while changing width.","对数增益随输入减弱。","Logarithmic gain decreases with input.","tanh","xSquared"],
  ["inverse-square","近场远场的衰减","Near-field error under inverse-square decay","沿半径对照近场和远场。","Compare near- and far-field errors as width changes.","近场斜率变化更快。","The near field requires much stronger curvature.","relu","xSquared"],
  ["ridge","狭窄脊线的联合特征","Narrow oblique ridge approximation","预测脊线方向。增宽隐藏层。","Predict the ridge direction and change network width.","狭峰依赖两个坐标的差。","The thin peak depends on the difference of coordinates.","tanh","xTimesY"],
  ["ramp-jump","采样错位的阶跃","Step mismatch across a moving baseline","变激活。检查边界两侧输出。","Change activations and compare outcomes on both sides of a step.","连续网络在断点处折中。","A continuous network smooths a discontinuous target.","tanh","xSquared"],
  ["period-alias","欠采样造成的频率别名","Frequency aliasing on a sampling lattice","沿网格检查低损失。再检查格间。","Inspect errors on the sample lattice and the inferred values between its lines.","格点间缺少观测约束。","Off-lattice predictions are not constrained by the observed labels.","tanh","sinX"],
  ["target-skew","输出偏态与极端误差","Asymmetric tail of a regression target","分别看主体和长尾的误差。","Inspect fitted errors in the dense center and right tail.","平方损失放大极端残差。","Squared error weights extreme residuals heavily.","relu","xSquared"],
  ["scatter-skew","输入密度与均方误差","Input density and local fit","比较密集区和稀疏区读数。","Inspect errors in dense and rare coordinate regions.","均方误差按样本密度加权。","Mean squared error gives denser regions more influence.","tanh","sinX"],
  ["plateau-imbalance","窄平台的误差权衡","Minority plateaus in an otherwise smooth response","改变批大小。观察窄平台残差。","Change batch size and inspect residuals on a rare plateau.","小区域可能缺席多个批次。","A rare region can be absent from multiple batches.","tanh","sinX"],
  ["parity-order","奇偶特征的外推限制","Odd-even regression symmetry","加单平方项。核对对跖位置。","Add a quadratic feature and compare opposite coordinates.","奇对称项与偶项的镜像不同。","Odd and even features transform differently under reflection.","tanh","ySquared"],
  ["reversal","曲率反转的拐点","Inflection and reversal in a cubic response","沿轴找斜率变号。试用平方项。","Locate the sign reversal in slope and compare a quadratic feature.","单平方项难还原两次转折。","A lone quadratic term cannot represent both turning points.","tanh","xSquared"],
  ["product-denominator","归一化响应的轴间竞争","Divisive normalization with interacting inputs","沿不同纵轴测横向斜率。","Measure the horizontal slope at multiple vertical offsets.","另一轴改变输入增益。","The other coordinate modulates the horizontal gain.","tanh","y"],
  ["quantile-regime","阈值条件的伪相关","Spurious correlation across sampling regimes","保留验证点。同查每个采样区。","Compare held-out points within each sampling regime.","总体相关可由采样选择造成。","Selection can induce overall correlation across regimes.","linear","y"],
] as const;
export const capstoneTraining = exercises.map(([key,title,english,description,englishDescription,rule,ruleEn,activation,feature])=>({
  id:"train-cap-"+key, space:"learning", title, english, description, englishDescription, level:"高级",
  topicIds:["linear-regression-residual-mse","train-test-split"], runtime:"TensorFlow Playground · 合成回归样本",
  path:"training-lab/index.html?surface=cap-"+key+"#problem=regression&regDataset=course-surface&activation="+activation+"&networkShape=4,2&seed=0.5581&x=true&y=true&showTestData=true",
  steps:[description,"先记录预测。再保持轮数相同。",rule],
  stepsEn:[englishDescription,"Predict first. Compare under equal epoch budgets.",ruleEn], feature,
} satisfies NativeCase & {feature:string}));
