import React, { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, Plus, Trash2, AlertTriangle, CheckCircle, Info } from 'lucide-react';

const DeadlockSimulator = () => {
  const [processes, setProcesses] = useState([
    { id: 'P1', allocated: [0, 1, 0], max: [7, 5, 3], color: '#3b82f6' },
    { id: 'P2', allocated: [2, 0, 0], max: [3, 2, 2], color: '#10b981' },
    { id: 'P3', allocated: [3, 0, 2], max: [9, 0, 2], color: '#f59e0b' },
    { id: 'P4', allocated: [2, 1, 1], max: [2, 2, 2], color: '#ef4444' },
    { id: 'P5', allocated: [0, 0, 2], max: [4, 3, 3], color: '#8b5cf6' }
  ]);

  const [available, setAvailable] = useState([3, 3, 2]);
  const [resourceTypes] = useState(['R1', 'R2', 'R3']);
  const [isRunning, setIsRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [detectionResult, setDetectionResult] = useState(null);
  const [waitForGraph, setWaitForGraph] = useState([]);
  const [recoveryMethod, setRecoveryMethod] = useState('terminate');
  const [log, setLog] = useState([]);
  const [showExplanation, setShowExplanation] = useState(true);

  const addLog = (message, type = 'info') => {
    setLog(prev => [...prev, { message, type, timestamp: Date.now() }]);
  };

  const calculateNeed = (process) => {
    return process.max.map((m, i) => m - process.allocated[i]);
  };

  const detectDeadlockBankersApproach = () => {
    addLog('Starting Deadlock Detection using Banker\'s Algorithm approach...', 'info');
    const work = [...available];
    const finish = Array(processes.length).fill(false);
    const safeSequence = [];
    let found = true;

    addLog(`Available resources: [${work.join(', ')}]`, 'info');

    while (found) {
      found = false;
      for (let i = 0; i < processes.length; i++) {
        if (!finish[i]) {
          const need = calculateNeed(processes[i]);
          const canAllocate = need.every((n, j) => n <= work[j]);
          
          if (canAllocate) {
            addLog(`Process ${processes[i].id} can complete. Need: [${need.join(', ')}]`, 'success');
            work.forEach((w, j) => work[j] = w + processes[i].allocated[j]);
            finish[i] = true;
            safeSequence.push(processes[i].id);
            found = true;
            addLog(`Resources released. New available: [${work.join(', ')}]`, 'info');
            break;
          }
        }
      }
    }

    const deadlockedProcesses = processes.filter((_, i) => !finish[i]);
    
    if (deadlockedProcesses.length > 0) {
      addLog(`⚠️ DEADLOCK DETECTED! Deadlocked processes: ${deadlockedProcesses.map(p => p.id).join(', ')}`, 'error');
      return {
        hasDeadlock: true,
        deadlockedProcesses,
        safeSequence,
        message: `Deadlock detected! ${deadlockedProcesses.length} process(es) are deadlocked.`
      };
    } else {
      addLog(`✓ No deadlock detected. Safe sequence: ${safeSequence.join(' → ')}`, 'success');
      return {
        hasDeadlock: false,
        deadlockedProcesses: [],
        safeSequence,
        message: `System is in safe state. Safe sequence: ${safeSequence.join(' → ')}`
      };
    }
  };

  const buildWaitForGraph = () => {
    const graph = [];
    processes.forEach((process, i) => {
      const need = calculateNeed(process);
      need.forEach((n, resourceIndex) => {
        if (n > available[resourceIndex]) {
          processes.forEach((holder, j) => {
            if (i !== j && holder.allocated[resourceIndex] > 0) {
              graph.push({ from: process.id, to: holder.id, resource: resourceTypes[resourceIndex] });
            }
          });
        }
      });
    });
    return graph;
  };

  const detectCycle = (graph) => {
    const adjList = {};
    processes.forEach(p => adjList[p.id] = []);
    graph.forEach(edge => {
      if (!adjList[edge.from].includes(edge.to)) {
        adjList[edge.from].push(edge.to);
      }
    });

    const visited = {};
    const recStack = {};
    const cycle = [];

    const dfs = (node, path) => {
      visited[node] = true;
      recStack[node] = true;
      path.push(node);

      for (const neighbor of adjList[node] || []) {
        if (!visited[neighbor]) {
          if (dfs(neighbor, [...path])) return true;
        } else if (recStack[neighbor]) {
          const cycleStart = path.indexOf(neighbor);
          cycle.push(...path.slice(cycleStart), neighbor);
          return true;
        }
      }

      recStack[node] = false;
      return false;
    };

    for (const node in adjList) {
      if (!visited[node]) {
        if (dfs(node, [])) {
          return cycle;
        }
      }
    }
    return null;
  };

  const recoverFromDeadlock = (deadlockedProcesses) => {
    if (recoveryMethod === 'terminate') {
      addLog('Recovery Strategy: Process Termination', 'info');
      const victimProcess = deadlockedProcesses.sort((a, b) => {
        const aTotal = a.allocated.reduce((sum, val) => sum + val, 0);
        const bTotal = b.allocated.reduce((sum, val) => sum + val, 0);
        return aTotal - bTotal;
      })[0];

      addLog(`Terminating process ${victimProcess.id} (smallest allocation)`, 'warning');
      
      const newAvailable = [...available];
      victimProcess.allocated.forEach((res, i) => {
        newAvailable[i] += res;
      });

      setAvailable(newAvailable);
      setProcesses(prev => prev.filter(p => p.id !== victimProcess.id));
      addLog(`Resources released: [${victimProcess.allocated.join(', ')}]`, 'success');
      addLog(`New available: [${newAvailable.join(', ')}]`, 'success');
      
      return `Terminated ${victimProcess.id}. Resources recovered.`;
    } else {
      addLog('Recovery Strategy: Resource Preemption', 'info');
      const victimProcess = deadlockedProcesses[0];
      const resourceToPreempt = victimProcess.allocated.findIndex(r => r > 0);
      
      if (resourceToPreempt !== -1) {
        addLog(`Preempting resource ${resourceTypes[resourceToPreempt]} from ${victimProcess.id}`, 'warning');
        
        const newProcesses = processes.map(p => {
          if (p.id === victimProcess.id) {
            const newAllocated = [...p.allocated];
            const preempted = newAllocated[resourceToPreempt];
            newAllocated[resourceToPreempt] = 0;
            
            const newAvailable = [...available];
            newAvailable[resourceToPreempt] += preempted;
            setAvailable(newAvailable);
            
            return { ...p, allocated: newAllocated };
          }
          return p;
        });
        
        setProcesses(newProcesses);
        addLog(`Resource ${resourceTypes[resourceToPreempt]} preempted and made available`, 'success');
        return `Preempted resource from ${victimProcess.id}`;
      }
    }
  };

  const runDetection = () => {
    setLog([]);
    addLog('=== Starting Deadlock Detection ===', 'info');
    
    const graph = buildWaitForGraph();
    setWaitForGraph(graph);
    addLog(`Built Wait-For Graph with ${graph.length} edges`, 'info');
    
    const cycle = detectCycle(graph);
    if (cycle) {
      addLog(`Cycle detected in Wait-For Graph: ${cycle.join(' → ')}`, 'error');
    }

    const result = detectDeadlockBankersApproach();
    setDetectionResult(result);

    if (result.hasDeadlock) {
      setTimeout(() => {
        const recoveryMsg = recoverFromDeadlock(result.deadlockedProcesses);
        addLog(recoveryMsg, 'success');
        addLog('=== Re-running detection after recovery ===', 'info');
        
        setTimeout(() => {
          const recheck = detectDeadlockBankersApproach();
          setDetectionResult(recheck);
        }, 1000);
      }, 2000);
    }
  };

  const addProcess = () => {
    const newId = `P${processes.length + 1}`;
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];
    setProcesses([...processes, {
      id: newId,
      allocated: [0, 0, 0],
      max: [3, 3, 3],
      color: colors[processes.length % colors.length]
    }]);
  };

  const removeProcess = (id) => {
    const process = processes.find(p => p.id === id);
    if (process) {
      const newAvailable = [...available];
      process.allocated.forEach((res, i) => {
        newAvailable[i] += res;
      });
      setAvailable(newAvailable);
      setProcesses(processes.filter(p => p.id !== id));
    }
  };

  const updateProcessAllocation = (processId, resourceIndex, value) => {
    setProcesses(processes.map(p => {
      if (p.id === processId) {
        const newAllocated = [...p.allocated];
        const oldValue = newAllocated[resourceIndex];
        const newValue = Math.max(0, Math.min(parseInt(value) || 0, p.max[resourceIndex]));
        newAllocated[resourceIndex] = newValue;
        
        const newAvailable = [...available];
        newAvailable[resourceIndex] += (oldValue - newValue);
        setAvailable(newAvailable);
        
        return { ...p, allocated: newAllocated };
      }
      return p;
    }));
  };

  const updateProcessMax = (processId, resourceIndex, value) => {
    setProcesses(processes.map(p => {
      if (p.id === processId) {
        const newMax = [...p.max];
        newMax[resourceIndex] = Math.max(0, parseInt(value) || 0);
        return { ...p, max: newMax };
      }
      return p;
    }));
  };

  const reset = () => {
    setProcesses([
      { id: 'P1', allocated: [0, 1, 0], max: [7, 5, 3], color: '#3b82f6' },
      { id: 'P2', allocated: [2, 0, 0], max: [3, 2, 2], color: '#10b981' },
      { id: 'P3', allocated: [3, 0, 2], max: [9, 0, 2], color: '#f59e0b' },
      { id: 'P4', allocated: [2, 1, 1], max: [2, 2, 2], color: '#ef4444' },
      { id: 'P5', allocated: [0, 0, 2], max: [4, 3, 3], color: '#8b5cf6' }
    ]);
    setAvailable([3, 3, 2]);
    setDetectionResult(null);
    setWaitForGraph([]);
    setLog([]);
  };

  const createDeadlockScenario = () => {
    setProcesses([
      { id: 'P1', allocated: [1, 0, 0], max: [3, 2, 2], color: '#3b82f6' },
      { id: 'P2', allocated: [0, 1, 0], max: [2, 3, 2], color: '#10b981' },
      { id: 'P3', allocated: [0, 0, 1], max: [2, 2, 3], color: '#f59e0b' }
    ]);
    setAvailable([0, 0, 0]);
    addLog('Created deadlock scenario: Circular wait condition', 'warning');
  };

  const styles = {
    container: {
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%)',
      padding: '24px',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    },
    maxWidth: {
      maxWidth: '1280px',
      margin: '0 auto'
    },
    card: {
      background: 'rgba(255, 255, 255, 0.1)',
      backdropFilter: 'blur(10px)',
      borderRadius: '12px',
      padding: '24px',
      marginBottom: '24px',
      border: '1px solid rgba(255, 255, 255, 0.2)'
    },
    title: {
      fontSize: '36px',
      fontWeight: 'bold',
      color: 'white',
      marginBottom: '8px',
      display: 'flex',
      alignItems: 'center',
      gap: '12px'
    },
    subtitle: {
      color: '#93c5fd',
      fontSize: '14px'
    },
    infoBox: {
      background: 'rgba(59, 130, 246, 0.2)',
      backdropFilter: 'blur(10px)',
      borderRadius: '12px',
      padding: '24px',
      marginBottom: '24px',
      border: '1px solid rgba(96, 165, 250, 0.3)'
    },
    grid3: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
      gap: '24px',
      marginBottom: '24px'
    },
    button: {
      width: '100%',
      padding: '12px 24px',
      borderRadius: '8px',
      border: 'none',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: '600',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      transition: 'all 0.2s',
      color: 'white'
    },
    buttonPrimary: {
      background: '#2563eb'
    },
    buttonWarning: {
      background: '#ca8a04'
    },
    buttonGray: {
      background: '#4b5563'
    },
    buttonGreen: {
      background: '#059669'
    },
    buttonRed: {
      background: '#dc2626'
    },
    input: {
      width: '80px',
      padding: '8px 12px',
      background: 'rgba(255, 255, 255, 0.1)',
      color: 'white',
      borderRadius: '6px',
      border: '1px solid rgba(255, 255, 255, 0.3)',
      textAlign: 'center',
      fontSize: '14px'
    },
    select: {
      width: '100%',
      padding: '8px 12px',
      background: 'rgba(255, 255, 255, 0.1)',
      color: 'white',
      borderRadius: '6px',
      border: '1px solid rgba(255, 255, 255, 0.3)',
      fontSize: '14px'
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      color: 'white'
    },
    th: {
      textAlign: 'center',
      padding: '12px',
      borderBottom: '1px solid rgba(255, 255, 255, 0.2)',
      fontSize: '14px'
    },
    td: {
      padding: '12px',
      textAlign: 'center',
      borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
    },
    logContainer: {
      background: 'rgba(0, 0, 0, 0.3)',
      borderRadius: '8px',
      padding: '16px',
      height: '256px',
      overflowY: 'auto',
      fontFamily: 'monospace',
      fontSize: '13px'
    },
    statusSuccess: {
      background: 'rgba(16, 185, 129, 0.2)',
      border: '1px solid #10b981',
      padding: '16px',
      borderRadius: '8px'
    },
    statusError: {
      background: 'rgba(239, 68, 68, 0.2)',
      border: '1px solid #ef4444',
      padding: '16px',
      borderRadius: '8px'
    },
    processLabel: {
      padding: '6px 12px',
      borderRadius: '6px',
      fontWeight: 'bold',
      fontFamily: 'monospace'
    },
    resourceItem: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: 'rgba(255, 255, 255, 0.05)',
      padding: '12px',
      borderRadius: '8px',
      marginBottom: '12px'
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.maxWidth}>
        <div style={styles.card}>
          <h1 style={styles.title}>
            {/* <AlertTriangle color="#fbbf24" size={36} /> */}
            Deadlock Detection & Recovery Simulator
          </h1>
          {/* <p style={styles.subtitle}>Operating Systems Course Project - Interactive Resource Allocation Visualization</p> */}
        </div>

        {showExplanation && (
          <div style={styles.infoBox}>
            <div style={{display: 'flex', alignItems: 'flex-start', gap: '12px'}}>
              {/* <Info color="#93c5fd" size={24} style={{flexShrink: 0, marginTop: '4px'}} /> */}
              <div style={{color: 'white'}}>
                <h3 style={{fontWeight: 'bold', fontSize: '18px', marginBottom: '8px'}}>How to Use This Simulator:</h3>
                <ol style={{listStyleType: 'decimal', paddingLeft: '20px', fontSize: '14px', color: '#dbeafe', lineHeight: '1.6'}}>
                  <li>Modify process allocations and maximum needs in the table below</li>
                  <li>Click "Run Detection" to check for deadlocks using Banker's Algorithm</li>
                  <li>View the Wait-For Graph to visualize resource dependencies</li>
                  <li>If deadlock is detected, recovery will automatically execute</li>
                  <li>Try "Create Deadlock Scenario" to see the algorithm in action</li>
                </ol>
                <button 
                  onClick={() => setShowExplanation(false)}
                  style={{marginTop: '12px', fontSize: '12px', color: '#dbeafe', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer'}}
                >
                  Hide explanation
                </button>
              </div>
            </div>
          </div>
        )}

        <div style={styles.grid3}>
          <div style={styles.card}>
            <h3 style={{fontSize: '20px', fontWeight: 'bold', color: 'white', marginBottom: '16px'}}>Available Resources</h3>
            <div>
              {resourceTypes.map((resource, i) => (
                <div key={resource} style={styles.resourceItem}>
                  <span style={{color: 'white', fontWeight: '600'}}>{resource}</span>
                  <input
                    type="number"
                    value={available[i]}
                    onChange={(e) => {
                      const newAvailable = [...available];
                      newAvailable[i] = Math.max(0, parseInt(e.target.value) || 0);
                      setAvailable(newAvailable);
                    }}
                    style={styles.input}
                  />
                </div>
              ))}
            </div>
          </div>

          <div style={styles.card}>
            <h3 style={{fontSize: '20px', fontWeight: 'bold', color: 'white', marginBottom: '16px'}}>Control Panel</h3>
            <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
              <button
                onClick={runDetection}
                style={{...styles.button, ...styles.buttonPrimary}}
                onMouseOver={(e) => e.target.style.background = '#1d4ed8'}
                onMouseOut={(e) => e.target.style.background = '#2563eb'}
              >
                <Play size={20} />
                Run Detection
              </button>
              <button
                onClick={createDeadlockScenario}
                style={{...styles.button, ...styles.buttonWarning}}
                onMouseOver={(e) => e.target.style.background = '#a16207'}
                onMouseOut={(e) => e.target.style.background = '#ca8a04'}
              >
                <AlertTriangle size={20} />
                Create Deadlock
              </button>
              <button
                onClick={reset}
                style={{...styles.button, ...styles.buttonGray}}
                onMouseOver={(e) => e.target.style.background = '#374151'}
                onMouseOut={(e) => e.target.style.background = '#4b5563'}
              >
                <RotateCcw size={20} />
                Reset
              </button>
            </div>
            
            <div style={{marginTop: '16px', paddingTop: '16px', borderTop: '1px solid rgba(255, 255, 255, 0.2)'}}>
              <label style={{color: 'white', fontWeight: '600', display: 'block', marginBottom: '8px'}}>Recovery Method:</label>
              <select
                value={recoveryMethod}
                onChange={(e) => setRecoveryMethod(e.target.value)}
                style={styles.select}
              >
                <option value="terminate">Process Termination</option>
                <option value="preempt">Resource Preemption</option>
              </select>
            </div>
          </div>

          <div style={styles.card}>
            <h3 style={{fontSize: '20px', fontWeight: 'bold', color: 'white', marginBottom: '16px'}}>Detection Status</h3>
            {detectionResult ? (
              <div style={detectionResult.hasDeadlock ? styles.statusError : styles.statusSuccess}>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px'}}>
                  {detectionResult.hasDeadlock ? (
                    <AlertTriangle color="#f87171" size={24} />
                  ) : (
                    <CheckCircle color="#4ade80" size={24} />
                  )}
                  <span style={{color: 'white', fontWeight: 'bold'}}>
                    {detectionResult.hasDeadlock ? 'Deadlock Detected!' : 'No Deadlock'}
                  </span>
                </div>
                <p style={{color: 'white', fontSize: '14px'}}>{detectionResult.message}</p>
                {detectionResult.deadlockedProcesses.length > 0 && (
                  <div style={{marginTop: '12px'}}>
                    <p style={{color: 'white', fontSize: '14px', fontWeight: '600'}}>Deadlocked Processes:</p>
                    <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px'}}>
                      {detectionResult.deadlockedProcesses.map(p => (
                        <span key={p.id} style={{padding: '4px 8px', background: '#dc2626', color: 'white', borderRadius: '4px', fontSize: '13px', fontFamily: 'monospace'}}>
                          {p.id}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{textAlign: 'center', padding: '32px 0', color: '#9ca3af'}}>
                <Info size={48} style={{margin: '0 auto 12px', opacity: 0.5}} />
                <p>Run detection to check for deadlocks</p>
              </div>
            )}
          </div>
        </div>

        <div style={styles.card}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'}}>
            <h3 style={{fontSize: '20px', fontWeight: 'bold', color: 'white'}}>Process Resource Table</h3>
            <button
              onClick={addProcess}
              style={{...styles.button, ...styles.buttonGreen, width: 'auto', padding: '8px 16px'}}
              onMouseOver={(e) => e.target.style.background = '#047857'}
              onMouseOut={(e) => e.target.style.background = '#059669'}
            >
              <Plus size={20} />
              Add Process
            </button>
          </div>
          
          <div style={{overflowX: 'auto'}}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Process</th>
                  {resourceTypes.map(r => (
                    <th key={`alloc-${r}`} style={styles.th}>Allocated<br/>{r}</th>
                  ))}
                  {resourceTypes.map(r => (
                    <th key={`max-${r}`} style={styles.th}>Max<br/>{r}</th>
                  ))}
                  {resourceTypes.map(r => (
                    <th key={`need-${r}`} style={styles.th}>Need<br/>{r}</th>
                  ))}
                  <th style={styles.th}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {processes.map(process => {
                  const need = calculateNeed(process);
                  return (
                    <tr key={process.id} style={{background: 'rgba(255, 255, 255, 0)'}}>
                      <td style={styles.td}>
                        <span style={{...styles.processLabel, backgroundColor: process.color}}>
                          {process.id}
                        </span>
                      </td>
                      {process.allocated.map((val, i) => (
                        <td key={`alloc-${i}`} style={styles.td}>
                          <input
                            type="number"
                            value={val}
                            onChange={(e) => updateProcessAllocation(process.id, i, e.target.value)}
                            style={{...styles.input, width: '64px'}}
                          />
                        </td>
                      ))}
                      {process.max.map((val, i) => (
                        <td key={`max-${i}`} style={styles.td}>
                          <input
                            type="number"
                            value={val}
                            onChange={(e) => updateProcessMax(process.id, i, e.target.value)}
                            style={{...styles.input, width: '64px'}}
                          />
                        </td>
                      ))}
                      {need.map((val, i) => (
                        <td key={`need-${i}`} style={styles.td}>
                          <span style={{
                            padding: '4px 8px',
                            borderRadius: '4px',
                            background: val > available[i] ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)',
                            color: val > available[i] ? '#fca5a5' : '#86efac'
                          }}>
                            {val}
                          </span>
                        </td>
                      ))}
                      <td style={styles.td}>
                        <button
                          onClick={() => removeProcess(process.id)}
                          style={{...styles.button, ...styles.buttonRed, width: 'auto', padding: '8px'}}
                          onMouseOver={(e) => e.target.style.background = '#b91c1c'}
                          onMouseOut={(e) => e.target.style.background = '#dc2626'}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {waitForGraph.length > 0 && (
          <div style={styles.card}>
            <h3 style={{fontSize: '20px', fontWeight: 'bold', color: 'white', marginBottom: '16px'}}>Wait-For Graph</h3>
            <div style={{background: 'rgba(255, 255, 255, 0.05)', borderRadius: '8px', padding: '24px'}}>
              <svg width="100%" height="300" style={{overflow: 'visible'}}>
                {processes.map((process, i) => {
                  const angle = (i / processes.length) * 2 * Math.PI - Math.PI / 2;
                  const x = 300 + Math.cos(angle) * 120;
                  const y = 150 + Math.sin(angle) * 120;
                  
                  return (
                    <g key={process.id}>
                      <circle cx={x} cy={y} r="30" fill={process.color} opacity="0.8" />
                      <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="white" fontWeight="bold" fontSize="16">
                        {process.id}
                      </text>
                    </g>
                  );
                })}
                
                {waitForGraph.map((edge, i) => {
                  const fromProcess = processes.find(p => p.id === edge.from);
                  const toProcess = processes.find(p => p.id === edge.to);
                  if (!fromProcess || !toProcess) return null;
                  
                  const fromIndex = processes.indexOf(fromProcess);
                  const toIndex = processes.indexOf(toProcess);
                  
                  const fromAngle = (fromIndex / processes.length) * 2 * Math.PI - Math.PI / 2;
                  const toAngle = (toIndex / processes.length) * 2 * Math.PI - Math.PI / 2;
                  
                  const x1 = 300 + Math.cos(fromAngle) * 120;
                  const y1 = 150 + Math.sin(fromAngle) * 120;
                  const x2 = 300 + Math.cos(toAngle) * 120;
                  const y2 = 150 + Math.sin(toAngle) * 120;
                  
                  const dx = x2 - x1;
                  const dy = y2 - y1;
                  const angle = Math.atan2(dy, dx);
                  
                  const startX = x1 + Math.cos(angle) * 30;
                  const startY = y1 + Math.sin(angle) * 30;
                  const endX = x2 - Math.cos(angle) * 30;
                  const endY = y2 - Math.sin(angle) * 30;
                  
                  return (
                    <g key={`edge-${i}`}>
                      <defs>
                        <marker
                          id={`arrowhead-${i}`}
                          markerWidth="10"
                          markerHeight="10"
                          refX="9"
                          refY="3"
                          orient="auto"
                        >
                          <polygon points="0 0, 10 3, 0 6" fill="#fbbf24" />
                        </marker>
                      </defs>
                      <line
                        x1={startX}
                        y1={startY}
                        x2={endX}
                        y2={endY}
                        stroke="#fbbf24"
                        strokeWidth="2"
                        markerEnd={`url(#arrowhead-${i})`}
                      />
                      <text
                        x={(startX + endX) / 2}
                        y={(startY + endY) / 2 - 10}
                        fill="#fbbf24"
                        fontSize="12"
                        textAnchor="middle"
                      >
                        {edge.resource}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p style={{color: '#9ca3af', fontSize: '14px', textAlign: 'center', marginTop: '16px'}}>
                Arrows show waiting dependencies between processes
              </p>
            </div>
          </div>
        )}

        <div style={styles.card}>
          <h3 style={{fontSize: '20px', fontWeight: 'bold', color: 'white', marginBottom: '16px'}}>Execution Log</h3>
          <div style={styles.logContainer}>
            {log.length === 0 ? (
              <div style={{color: '#6b7280', textAlign: 'center', paddingTop: '100px'}}>
                No logs yet. Run detection to see the algorithm execution.
              </div>
            ) : (
              log.map((entry, i) => (
                <div key={i} style={{
                  marginBottom: '8px',
                  padding: '8px',
                  borderRadius: '4px',
                  background: entry.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 
                             entry.type === 'success' ? 'rgba(16, 185, 129, 0.1)' : 
                             entry.type === 'warning' ? 'rgba(251, 191, 36, 0.1)' : 
                             'rgba(255, 255, 255, 0.05)',
                  color: entry.type === 'error' ? '#fca5a5' : 
                         entry.type === 'success' ? '#86efac' : 
                         entry.type === 'warning' ? '#fde047' : 
                         '#d1d5db'
                }}>
                  {entry.message}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeadlockSimulator;