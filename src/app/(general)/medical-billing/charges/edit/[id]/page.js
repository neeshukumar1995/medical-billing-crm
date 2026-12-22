'use client'
import React, { useState, useEffect, useMemo } from 'react'
import PageHeader from '@/components/shared/pageHeader/PageHeader'
import crmInstance from '@/utils/crmInstance'
import { useRouter, useParams } from 'next/navigation'
import Swal from 'sweetalert2'
import { FiSave, FiEdit3, FiPlus, FiTrash2 } from 'react-icons/fi'
import PermissionGuard from '@/components/shared/PermissionGuard'
import Spinner from '@/components/shared/Spinner'
import { decryptId } from '@/utils/decryptId'
import { toInputDate } from '@/utils/formatDate'

const DX_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']
const normalizeDxCodes = (codes) => Array.from({ length: 12 }, (_, i) => (Array.isArray(codes) && codes[i] ? codes[i] : ''))

const emptyItem = {
    codeType: 'cpt',
    cpt_code_id: '',
    hcpcs_code_id: '',
    modifier_1: '',
    modifier_2: '',
    modifier_3: '',
    modifier_4: '',
    units: 1,
    charge_amount: '',
    diagnosis_pointer_1: '',
    diagnosis_pointer_2: '',
    diagnosis_pointer_3: '',
    diagnosis_pointer_4: '',
    place_of_service_id: '',
}

const page = () => {
    const router = useRouter()
    const params = useParams()
    const actualId = useMemo(() => decryptId(params.id), [params.id])

    const [dosFrom, setDosFrom] = useState('')
    const [dosTo, setDosTo] = useState('')
    const [orderingProvider1Id, setOrderingProvider1Id] = useState('')
    const [orderingProvider2Id, setOrderingProvider2Id] = useState('')
    const [orderingProvider3Id, setOrderingProvider3Id] = useState('')
    const [diagnosisCodes, setDiagnosisCodes] = useState(() => Array(12).fill(''))
    const [items, setItems] = useState([{ ...emptyItem }])
    const [encounterLabel, setEncounterLabel] = useState('')

    const [providers, setProviders] = useState([])
    const [icd10Codes, setIcd10Codes] = useState([])
    const [cptCodes, setCptCodes] = useState([])
    const [hcpcsCodes, setHcpcsCodes] = useState([])
    const [placesOfService, setPlacesOfService] = useState([])

    const [isLoading, setIsLoading] = useState(false)
    const [isFetching, setIsFetching] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {
        const load = async () => {
            try {
                setIsFetching(true)
                const [chargeRes, provRes, icdRes, cptRes, hcpcsRes, posRes] = await Promise.all([
                    crmInstance.get(`/medical-billing/charges/${actualId}`),
                    crmInstance.get('/medical-billing/providers', { params: { per_page: 500 } }),
                    crmInstance.get('/medical-billing/icd10-codes', { params: { per_page: 500 } }),
                    crmInstance.get('/medical-billing/cpt-codes', { params: { per_page: 500 } }),
                    crmInstance.get('/medical-billing/hcpcs-codes', { params: { per_page: 500 } }),
                    crmInstance.get('/medical-billing/place-of-services'),
                ])
                const charge = chargeRes.data
                setDosFrom(toInputDate(charge.dos_from))
                setDosTo(toInputDate(charge.dos_to))
                setOrderingProvider1Id(charge.ordering_provider_1_id || '')
                setOrderingProvider2Id(charge.ordering_provider_2_id || '')
                setOrderingProvider3Id(charge.ordering_provider_3_id || '')
                setDiagnosisCodes(normalizeDxCodes(charge.diagnosis_codes))
                setEncounterLabel(charge.encounter?.encounter_number || '')
                setItems((charge.items || []).map(it => {
                    const legacyPtrs = (!it.diagnosis_pointer_1 && !it.diagnosis_pointer_2 && !it.diagnosis_pointer_3 && !it.diagnosis_pointer_4 && it.diagnosis_pointer)
                        ? String(it.diagnosis_pointer).split(',').map(s => s.trim())
                        : []
                    return {
                        codeType: it.cpt_code_id ? 'cpt' : 'hcpcs',
                        cpt_code_id: it.cpt_code_id || '',
                        hcpcs_code_id: it.hcpcs_code_id || '',
                        modifier_1: it.modifier_1 || '',
                        modifier_2: it.modifier_2 || '',
                        modifier_3: it.modifier_3 || '',
                        modifier_4: it.modifier_4 || '',
                        units: it.units,
                        charge_amount: it.charge_amount,
                        diagnosis_pointer_1: it.diagnosis_pointer_1 || legacyPtrs[0] || '',
                        diagnosis_pointer_2: it.diagnosis_pointer_2 || legacyPtrs[1] || '',
                        diagnosis_pointer_3: it.diagnosis_pointer_3 || legacyPtrs[2] || '',
                        diagnosis_pointer_4: it.diagnosis_pointer_4 || legacyPtrs[3] || '',
                        place_of_service_id: it.place_of_service_id || '',
                    }
                }))
                setProviders(provRes.data?.data || [])
                setIcd10Codes(icdRes.data?.data || [])
                setCptCodes(cptRes.data?.data || [])
                setHcpcsCodes(hcpcsRes.data?.data || [])
                setPlacesOfService(posRes.data?.data || [])
                setError('')
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load charge data.')
            } finally {
                setIsFetching(false)
            }
        }
        if (actualId) load()
    }, [actualId])

    const updateDiagnosisCode = (index, value) => {
        setDiagnosisCodes(prev => prev.map((code, i) => (i === index ? value : code)))
    }

    const updateItem = (index, field, value) => {
        setItems(prev => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)))
    }
    const addItem = () => setItems(prev => [...prev, { ...emptyItem }])
    const removeItem = (index) => setItems(prev => prev.filter((_, i) => i !== index))
    const total = items.reduce((sum, it) => sum + (Number(it.units || 0) * Number(it.charge_amount || 0)), 0)

    const handleSubmit = async (e) => {
        e.preventDefault()
        setIsLoading(true)
        setError('')

        try {
            const payload = {
                dos_from: dosFrom,
                dos_to: dosTo || null,
                ordering_provider_1_id: orderingProvider1Id || null,
                ordering_provider_2_id: orderingProvider2Id || null,
                ordering_provider_3_id: orderingProvider3Id || null,
                diagnosis_codes: diagnosisCodes.map(c => (c && c.trim() ? c.trim() : null)),
                items: items.map(it => {
                    const ptrs = [it.diagnosis_pointer_1, it.diagnosis_pointer_2, it.diagnosis_pointer_3, it.diagnosis_pointer_4]
                        .map(v => (v || '').trim())
                        .filter(Boolean)
                    return {
                        cpt_code_id: it.codeType === 'cpt' ? it.cpt_code_id : null,
                        hcpcs_code_id: it.codeType === 'hcpcs' ? it.hcpcs_code_id : null,
                        modifier_1: it.modifier_1 || null,
                        modifier_2: it.modifier_2 || null,
                        modifier_3: it.modifier_3 || null,
                        modifier_4: it.modifier_4 || null,
                        units: it.units,
                        charge_amount: it.charge_amount,
                        diagnosis_pointer: ptrs.length ? ptrs.join(',') : null,
                        diagnosis_pointer_1: it.diagnosis_pointer_1 || null,
                        diagnosis_pointer_2: it.diagnosis_pointer_2 || null,
                        diagnosis_pointer_3: it.diagnosis_pointer_3 || null,
                        diagnosis_pointer_4: it.diagnosis_pointer_4 || null,
                        place_of_service_id: it.place_of_service_id || null,
                    }
                }),
            }
            const response = await crmInstance.put(`/medical-billing/charges/${actualId}`, payload)
            if (response.status === 200) {
                Swal.fire({
                    title: 'Success!', text: 'Charge updated successfully!', icon: 'success',
                    confirmButtonText: 'OK', confirmButtonColor: '#007bff'
                }).then(() => router.push('/medical-billing/charges'))
            }
        } catch (err) {
            const validationErrors = err.response?.data?.errors
            setError(validationErrors ? Object.values(validationErrors).flat().join(' ') : (err.response?.data?.message || 'Failed to update charge'))
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <PermissionGuard permission="medical_charges.manage" redirect={false}>
            <PageHeader>
                <div className="d-flex align-items-center gap-2 page-header-right-items-wrapper">
                </div>
            </PageHeader>
            <div className='main-content'>
                <div className='row'>
                    <div className="col-lg-12">
                        <div className="card shadow-lg border-0" style={{ borderRadius: '20px' }}>
                            <div className="card-body">
                                <h2 className="card-title fw-bold text-dark d-flex align-items-center gap-2">
                                    <FiEdit3 /> Edit Charge
                                </h2>
                                {!isFetching && <p className="text-muted small mb-0">Encounter: {encounterLabel}</p>}
                            </div>
                            <div className="card-body pt-0">
                                {error && <div className="alert alert-danger">{error}</div>}

                                {isFetching ? (
                                    <div className="d-flex justify-content-center py-5">
                                        <Spinner label="Loading charge..." variant="spinner" />
                                    </div>
                                ) : (
                                    <form onSubmit={handleSubmit}>
                                        <div className="row g-4 mb-4">
                                            <div className="col-md-6">
                                                <label className="form-label">DOS From <span className="text-danger">*</span></label>
                                                <input type="date" className="form-control" value={dosFrom} onChange={(e) => setDosFrom(e.target.value)} required disabled={isLoading} />
                                            </div>
                                            <div className="col-md-6">
                                                <label className="form-label">DOS To</label>
                                                <input type="date" className="form-control" value={dosTo} onChange={(e) => setDosTo(e.target.value)} disabled={isLoading} />
                                            </div>
                                        </div>

                                        {/* Ordering Providers (3 dropdowns) */}
                                        <h5 className="mb-3">Ordering Providers</h5>
                                        <div className="row g-3 mb-4">
                                            <div className="col-md-4">
                                                <label className="form-label">Ordering Provider 1</label>
                                                <select className="form-select" value={orderingProvider1Id} onChange={(e) => setOrderingProvider1Id(e.target.value)} disabled={isLoading}>
                                                    <option value="">Select Ordering Provider 1</option>
                                                    {providers.map(p => (
                                                        <option key={p.id} value={p.id}>
                                                            {p.first_name} {p.last_name}{p.npi ? ` (NPI: ${p.npi})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="col-md-4">
                                                <label className="form-label">Ordering Provider 2</label>
                                                <select className="form-select" value={orderingProvider2Id} onChange={(e) => setOrderingProvider2Id(e.target.value)} disabled={isLoading}>
                                                    <option value="">Select Ordering Provider 2</option>
                                                    {providers.map(p => (
                                                        <option key={p.id} value={p.id}>
                                                            {p.first_name} {p.last_name}{p.npi ? ` (NPI: ${p.npi})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="col-md-4">
                                                <label className="form-label">Ordering Provider 3</label>
                                                <select className="form-select" value={orderingProvider3Id} onChange={(e) => setOrderingProvider3Id(e.target.value)} disabled={isLoading}>
                                                    <option value="">Select Ordering Provider 3</option>
                                                    {providers.map(p => (
                                                        <option key={p.id} value={p.id}>
                                                            {p.first_name} {p.last_name}{p.npi ? ` (NPI: ${p.npi})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        {/* 12 Diagnosis Codes (ICD-10) */}
                                        <h5 className="mb-3">Diagnosis Codes (1–12)</h5>
                                        <datalist id="icd10-code-options-edit">
                                            {icd10Codes.map(c => (
                                                <option key={c.id} value={c.code}>{c.code} - {c.description}</option>
                                            ))}
                                        </datalist>
                                        <div className="row g-3 mb-4">
                                            {diagnosisCodes.map((dx, idx) => (
                                                <div key={idx} className="col-md-3 col-sm-6">
                                                    <label className="form-label small mb-1">
                                                        DX {idx + 1} ({DX_LETTERS[idx]})
                                                    </label>
                                                    <input
                                                        type="text"
                                                        list="icd10-code-options-edit"
                                                        className="form-control form-control-sm"
                                                        placeholder={`ICD-10 Code #${idx + 1}`}
                                                        value={dx}
                                                        onChange={(e) => updateDiagnosisCode(idx, e.target.value)}
                                                        disabled={isLoading}
                                                        maxLength={20}
                                                    />
                                                </div>
                                            ))}
                                        </div>

                                        <h5 className="mb-3">Service Lines</h5>
                                        {items.map((item, index) => (
                                            <div key={index} className="border rounded p-3 mb-3">
                                                <div className="row g-3">
                                                    <div className="col-md-2">
                                                        <label className="form-label">Code Type</label>
                                                        <select className="form-select" value={item.codeType} onChange={(e) => updateItem(index, 'codeType', e.target.value)} disabled={isLoading}>
                                                            <option value="cpt">CPT</option>
                                                            <option value="hcpcs">HCPCS</option>
                                                        </select>
                                                    </div>
                                                    <div className="col-md-4">
                                                        <label className="form-label">Code <span className="text-danger">*</span></label>
                                                        {item.codeType === 'cpt' ? (
                                                            <select className="form-select" value={item.cpt_code_id} onChange={(e) => updateItem(index, 'cpt_code_id', e.target.value)} required disabled={isLoading}>
                                                                <option value="">Select CPT</option>
                                                                {cptCodes.map(c => <option key={c.id} value={c.id}>{c.code} - {c.description}</option>)}
                                                            </select>
                                                        ) : (
                                                            <select className="form-select" value={item.hcpcs_code_id} onChange={(e) => updateItem(index, 'hcpcs_code_id', e.target.value)} required disabled={isLoading}>
                                                                <option value="">Select HCPCS</option>
                                                                {hcpcsCodes.map(c => <option key={c.id} value={c.id}>{c.code} - {c.description}</option>)}
                                                            </select>
                                                        )}
                                                    </div>
                                                    <div className="col-md-2">
                                                        <label className="form-label">Units <span className="text-danger">*</span></label>
                                                        <input type="number" step="0.01" min="0.01" className="form-control" value={item.units} onChange={(e) => updateItem(index, 'units', e.target.value)} required disabled={isLoading} />
                                                    </div>
                                                    <div className="col-md-3">
                                                        <label className="form-label">Amount <span className="text-danger">*</span></label>
                                                        <input type="number" step="0.01" min="0" className="form-control" value={item.charge_amount} onChange={(e) => updateItem(index, 'charge_amount', e.target.value)} required disabled={isLoading} />
                                                    </div>
                                                    <div className="col-md-1 d-flex align-items-end">
                                                        {items.length > 1 && (
                                                            <button type="button" className="btn btn-outline-danger" onClick={() => removeItem(index)} disabled={isLoading}>
                                                                <FiTrash2 />
                                                            </button>
                                                        )}
                                                    </div>

                                                    {/* Modifiers 1-4 */}
                                                    <div className="col-md-2 col-6">
                                                        <label className="form-label">Mod 1</label>
                                                        <input type="text" className="form-control" value={item.modifier_1} onChange={(e) => updateItem(index, 'modifier_1', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-2 col-6">
                                                        <label className="form-label">Mod 2</label>
                                                        <input type="text" className="form-control" value={item.modifier_2} onChange={(e) => updateItem(index, 'modifier_2', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-2 col-6">
                                                        <label className="form-label">Mod 3</label>
                                                        <input type="text" className="form-control" value={item.modifier_3} onChange={(e) => updateItem(index, 'modifier_3', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-2 col-6">
                                                        <label className="form-label">Mod 4</label>
                                                        <input type="text" className="form-control" value={item.modifier_4} onChange={(e) => updateItem(index, 'modifier_4', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-4">
                                                        <label className="form-label">Place of Service</label>
                                                        <select className="form-select" value={item.place_of_service_id} onChange={(e) => updateItem(index, 'place_of_service_id', e.target.value)} disabled={isLoading}>
                                                            <option value="">Select</option>
                                                            {placesOfService.map(pos => <option key={pos.id} value={pos.id}>{pos.code} - {pos.description}</option>)}
                                                        </select>
                                                    </div>

                                                    {/* Diagnosis Pointers 1-4 */}
                                                    <div className="col-md-3 col-6">
                                                        <label className="form-label">Pointer 1</label>
                                                        <input type="text" className="form-control" placeholder="e.g. 1 / A" value={item.diagnosis_pointer_1} onChange={(e) => updateItem(index, 'diagnosis_pointer_1', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-3 col-6">
                                                        <label className="form-label">Pointer 2</label>
                                                        <input type="text" className="form-control" placeholder="e.g. 2 / B" value={item.diagnosis_pointer_2} onChange={(e) => updateItem(index, 'diagnosis_pointer_2', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-3 col-6">
                                                        <label className="form-label">Pointer 3</label>
                                                        <input type="text" className="form-control" placeholder="e.g. 3 / C" value={item.diagnosis_pointer_3} onChange={(e) => updateItem(index, 'diagnosis_pointer_3', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                    <div className="col-md-3 col-6">
                                                        <label className="form-label">Pointer 4</label>
                                                        <input type="text" className="form-control" placeholder="e.g. 4 / D" value={item.diagnosis_pointer_4} onChange={(e) => updateItem(index, 'diagnosis_pointer_4', e.target.value)} disabled={isLoading} maxLength={10} />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}

                                        <button type="button" className="btn btn-sm btn-outline-primary mb-4" onClick={addItem} disabled={isLoading}>
                                            <FiPlus className="me-1" /> Add Line
                                        </button>

                                        <div className="text-end mb-4">
                                            <strong>Total: ${total.toFixed(2)}</strong>
                                        </div>

                                        <div className="text-center d-flex gap-3 justify-content-center">
                                            <button type="submit" className="btn btn-lg btn-primary" disabled={isLoading}>
                                                {isLoading ? (
                                                    <>
                                                        <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                                        Updating...
                                                    </>
                                                ) : (
                                                    <>
                                                        <FiSave className="me-2" />
                                                        Update Charge
                                                    </>
                                                )}
                                            </button>
                                            <button type="button" className="btn btn-lg btn-outline-secondary" onClick={() => router.push('/medical-billing/charges')} disabled={isLoading}>
                                                Cancel
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </PermissionGuard>
    )
}

export default page
