export function features(password) {
  if (typeof password !== 'string' || password.length < 1 || password.length > 256) throw new Error('Enter a password between 1 and 256 characters.');
  if (!/^[\x20-\x7e]+$/.test(password)) throw new Error('Use English letters, numbers, spaces, and standard keyboard symbols. These models are configured for printable ASCII.');
  const count = regex => (password.match(regex) || []).length;
  return {length:password.length, uppercase:count(/[A-Z]/g), lowercase:count(/[a-z]/g), digits:count(/[0-9]/g), special:count(/[^A-Za-z0-9]/g)};
}
const argmax = values => values.indexOf(Math.max(...values));
export function networkPredict(values, model) {
  const f = Math.fround;
  let x = values.map((v,i)=>f(f(v-model.mean[i])/Math.max(f(Math.sqrt(model.variance[i])),1e-7)));
  for(const layer of model.layers) {
    let y = layer.bias.map((b,j)=>f(x.reduce((sum,v,i)=>sum+v*layer.kernel[i][j],0)+b));
    if(layer.activation==='relu') y=y.map(v=>Math.max(0,v));
    else if(layer.activation==='softmax') {const max=Math.max(...y),e=y.map(v=>Math.exp(v-max)),sum=e.reduce((a,b)=>a+b,0);y=e.map(v=>v/sum)}
    else throw new Error('Unsupported network activation');
    x=y;
  }
  return x;
}
export function treePredict(values, tree) {
  let node=0;
  while(tree.left[node]!==-1)node=values[tree.feature[node]]<=tree.threshold[node]?tree.left[node]:tree.right[node];
  return tree.classes[argmax(tree.values[node])];
}
export function checkPassword(password, artifacts) {
  const extracted=features(password),x=artifacts.features.map(key=>extracted[key]);
  const h5=argmax(networkPredict(x,artifacts.network)),pkl=treePredict(x,artifacts.tree);
  return {strength:artifacts.labels[Math.min(h5,pkl)],predictions:{h5:artifacts.labels[h5],pkl:artifacts.labels[pkl]},features:extracted,disagreement:h5!==pkl,label_mapping_confirmed:artifacts.labelMappingConfirmed};
}
