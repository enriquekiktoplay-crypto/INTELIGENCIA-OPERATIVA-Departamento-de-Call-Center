'use strict';
const path=require('node:path');
function monthContext(cutoff,expectedMonth){
 if(typeof cutoff!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)||new Date(cutoff+'T00:00:00Z').toJSON()?.slice(0,10)!==cutoff)throw Error('Invalid cutoff date');
 const month=cutoff.slice(0,7);
 if(typeof expectedMonth!=='string'||month!==expectedMonth)throw Error('Cutoff does not match explicit target month');
 const [year,m]=month.split('-').map(Number),lastDay=new Date(Date.UTC(year,m,0)).toISOString().slice(0,10);
 return {month,cutoff,from:month+'-01',lastDay,timezone:'America/Caracas',files:{operational:'daily-'+month+'.enc.json',tipifications:'tipificaciones-'+month+'.enc.json',presence:'presence-daily-'+month+'.enc.json'}};
}
function assertOutput(cutoff,expectedMonth,kind,output){
 const ctx=monthContext(cutoff,expectedMonth);
 if(!Object.hasOwn(ctx.files,kind)||path.basename(output)!==ctx.files[kind])throw Error('Output must match the explicit target month and dataset');
 return ctx;
}
module.exports={monthContext,assertOutput};
