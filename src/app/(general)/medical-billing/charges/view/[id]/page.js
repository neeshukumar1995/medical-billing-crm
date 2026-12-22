'use client'
import React, { useState, useEffect, useMemo } from 'react'
import PageHeader from '@/components/shared/pageHeader/PageHeader'
import crmInstance from '@/utils/crmInstance'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { FiArrowLeft, FiEdit3, FiFileText, FiUser, FiUserCheck, FiList, FiClipboard } from 'react-icons/fi'
import PermissionGuard from '@/components/shared/PermissionGuard'
import Spinner from '@/components/shared/Spinner'
import { usePermissions } from '@/hooks/usePermissions'
import { decryptId } from '@/utils/decryptId'
import { encryptId } from '@/utils/encryptId'
import { formatDate, formatDateTime } from '@/utils/formatDate'

const STATUS_COLORS = { draft: 'secondary', ready: 'info', billed: 'success', voided: 'danger' }
const CLAIM_STATUS_COLORS = {
    draft: 'secondary', ready: 'info', submitted: 'primary', accepted: 'success',
    rejected: 'danger', pending: 'warning', denied: 'danger', partially_paid: 'warning',
    paid: 'success', closed: 'secondary',
}
const DX_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']

const Field = ({ label, value }) => (
    <div className="col-md-4 col-sm-6">
        <div className="text-muted small">{label}</div>
        <div className="fw-semibold">{value || <span className="text-muted">—</span>}</div>
    </div>
)

const formatProvider = (prov) => {
    if (!prov) return null
    const name = [prov.first_name, prov.last_name].filter(Boolean).join(' ')
    return prov.npi ? `${name} (NPI: ${prov.npi})` : name
}

const page = () => {
    const params = useParams()
    const actualId = useMemo(() => decryptId(params.id), [params.id])
    const { hasPermission } = usePermissions()

    const [charge, setCharge] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {
        const loadCharge = async () => {
            try {
                setLoading(true)
                const response = await crmInstance.get(`/medical-billing/charges/${actualId}`)
                setCharge(response.data)
                setError('')
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load charge details.')
            } finally {
                setLoading(false)
            }
        }
        if (actualId) loadCharge()
    }, [actualId])

    const dxCodes = Array.from({ length: 12 }, (_, i) => (
        Array.isArray(charge?.diagnosis_codes) && charge.diagnosis_codes[i] ? charge.diagnosis_codes[i] : ''
    ))

    return (
        <PermissionGuard permission="medical_charges.manage" redirect={false}>
            <PageHeader>
                <div className="d-flex align-items-center gap-2 page-header-right-items-wrapper">
                    <Link href="/medical-billing/charges" className="btn btn-outline-secondary">
                        <FiArrowLeft className="me-2" />
                        Back to Charges
                    </Link>
                    {charge && hasPermission('medical_charges.manage') && charge.status !== 'billed' && (
                        <Link href={`/medical-billing/charges/edit/${encryptId(charge.id)}`} className="btn btn-primary">
                            <FiEdit3 className="me-2" />
                            Edit Charge
                        </Link>
                    )}
                </div>
            </PageHeader>

            <div className="main-content">
                <div className="row">
                    <div className="col-lg-12">
                        {error && <div className="alert alert-danger">{error}</div>}

                        {loading ? (
                            <div className="d-flex justify-content-center py-5">
                                <Spinner label="Loading charge details..." variant="spinner" />
                            </div>
                        ) : charge ? (
                            <div className="d-flex flex-column gap-4">
                                {/* Header & Basic Summary */}
                                <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
                                    <div className="card-body">
                                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom">
                                            <div>
                                                <h3 className="fw-bold mb-1 d-flex align-items-center gap-2">
                                                    <FiFileText className="text-primary" />
                                                    Charge #{charge.id}
                                                    <span className={`badge bg-soft-${STATUS_COLORS[charge.status] || 'secondary'} text-${STATUS_COLORS[charge.status] || 'secondary'} text-capitalize fs-6`}>
                                                        {charge.status}
                                                    </span>
                                                </h3>
                                                <p className="text-muted small mb-0">
                                                    Encounter: <strong>{charge.encounter?.encounter_number || 'N/A'}</strong>
                                                    {charge.created_at && <> &middot; Created: {formatDateTime(charge.created_at)}</>}
                                                </p>
                                            </div>
                                            <div className="text-end">
                                                <div className="text-muted small">Total Charge</div>
                                                <h3 className="fw-bold text-primary mb-0">
                                                    ${Number(charge.total_charge || 0).toFixed(2)}
                                                </h3>
                                            </div>
                                        </div>

                                        <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                                            <FiUser /> Patient &amp; Service Details
                                        </h6>
                                        <div className="row g-3">
                                            <Field
                                                label="Patient"
                                                value={charge.patient ? `${charge.patient.first_name} ${charge.patient.last_name}${charge.patient.patient_number ? ` (#${charge.patient.patient_number})` : ''}` : null}
                                            />
                                            <Field
                                                label="Rendering Provider"
                                                value={formatProvider(charge.provider)}
                                            />
                                            <Field
                                                label="Encounter #"
                                                value={charge.encounter?.encounter_number}
                                            />
                                            <Field
                                                label="DOS From"
                                                value={formatDate(charge.dos_from)}
                                            />
                                            <Field
                                                label="DOS To"
                                                value={formatDate(charge.dos_to)}
                                            />
                                            <Field
                                                label="Service Lines Count"
                                                value={(charge.items || []).length}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Ordering Providers (1, 2, 3) */}
                                <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
                                    <div className="card-body">
                                        <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                                            <FiUserCheck /> Ordering Providers
                                        </h6>
                                        <div className="row g-3">
                                            <Field label="Ordering Provider 1" value={formatProvider(charge.ordering_provider1)} />
                                            <Field label="Ordering Provider 2" value={formatProvider(charge.ordering_provider2)} />
                                            <Field label="Ordering Provider 3" value={formatProvider(charge.ordering_provider3)} />
                                        </div>
                                    </div>
                                </div>

                                {/* Diagnosis Codes (1-12) */}
                                <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
                                    <div className="card-body">
                                        <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                                            <FiClipboard /> Diagnosis Codes (1–12)
                                        </h6>
                                        <div className="row g-2">
                                            {dxCodes.map((code, idx) => (
                                                <div key={idx} className="col-md-3 col-sm-4 col-6">
                                                    <div className={`border rounded p-2 ${code ? 'bg-soft-primary border-primary' : 'bg-light'}`}>
                                                        <div className="text-muted" style={{ fontSize: '11px' }}>
                                                            DX {idx + 1} ({DX_LETTERS[idx]})
                                                        </div>
                                                        <div className={`fw-semibold ${code ? 'text-primary' : 'text-muted'}`}>
                                                            {code || '—'}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* Service Lines */}
                                <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
                                    <div className="card-body">
                                        <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                                            <FiList /> Service Lines
                                        </h6>
                                        <div className="table-responsive">
                                            <table className="table table-hover table-bordered align-middle mb-0">
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>#</th>
                                                        <th>Type</th>
                                                        <th>Procedure Code</th>
                                                        <th>Mod 1</th>
                                                        <th>Mod 2</th>
                                                        <th>Mod 3</th>
                                                        <th>Mod 4</th>
                                                        <th>Ptr 1</th>
                                                        <th>Ptr 2</th>
                                                        <th>Ptr 3</th>
                                                        <th>Ptr 4</th>
                                                        <th>POS</th>
                                                        <th className="text-end">Units</th>
                                                        <th className="text-end">Amount</th>
                                                        <th className="text-end">Line Total</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(charge.items || []).length === 0 ? (
                                                        <tr>
                                                            <td colSpan="15" className="text-center text-muted py-4">
                                                                No service lines recorded.
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        charge.items.map((item, idx) => {
                                                            const isCpt = Boolean(item.cpt_code_id)
                                                            const codeObj = isCpt ? item.cpt_code : item.hcpcs_code
                                                            const lineTotal = Number(item.units || 0) * Number(item.charge_amount || 0)
                                                            const legacyPtrs = (!item.diagnosis_pointer_1 && !item.diagnosis_pointer_2 && !item.diagnosis_pointer_3 && !item.diagnosis_pointer_4 && item.diagnosis_pointer)
                                                                ? String(item.diagnosis_pointer).split(',').map(s => s.trim())
                                                                : []
                                                            return (
                                                                <tr key={item.id || idx}>
                                                                    <td>{idx + 1}</td>
                                                                    <td>
                                                                        <span className="badge bg-soft-info text-info text-uppercase">
                                                                            {isCpt ? 'CPT' : 'HCPCS'}
                                                                        </span>
                                                                    </td>
                                                                    <td>
                                                                        <div className="fw-semibold">{codeObj?.code || item.code || 'N/A'}</div>
                                                                        {codeObj?.description && (
                                                                            <div className="text-muted small">{codeObj.description}</div>
                                                                        )}
                                                                    </td>
                                                                    <td>{item.modifier_1 || '—'}</td>
                                                                    <td>{item.modifier_2 || '—'}</td>
                                                                    <td>{item.modifier_3 || '—'}</td>
                                                                    <td>{item.modifier_4 || '—'}</td>
                                                                    <td>{item.diagnosis_pointer_1 || legacyPtrs[0] || '—'}</td>
                                                                    <td>{item.diagnosis_pointer_2 || legacyPtrs[1] || '—'}</td>
                                                                    <td>{item.diagnosis_pointer_3 || legacyPtrs[2] || '—'}</td>
                                                                    <td>{item.diagnosis_pointer_4 || legacyPtrs[3] || '—'}</td>
                                                                    <td>
                                                                        {item.place_of_service
                                                                            ? `${item.place_of_service.code} - ${item.place_of_service.description}`
                                                                            : '—'}
                                                                    </td>
                                                                    <td className="text-end">{item.units}</td>
                                                                    <td className="text-end">${Number(item.charge_amount || 0).toFixed(2)}</td>
                                                                    <td className="text-end fw-semibold">${lineTotal.toFixed(2)}</td>
                                                                </tr>
                                                            )
                                                        })
                                                    )}
                                                </tbody>
                                                {(charge.items || []).length > 0 && (
                                                    <tfoot>
                                                        <tr className="table-light">
                                                            <td colSpan="14" className="text-end fw-bold">Total Charge:</td>
                                                            <td className="text-end fw-bold text-primary">
                                                                ${Number(charge.total_charge || 0).toFixed(2)}
                                                            </td>
                                                        </tr>
                                                    </tfoot>
                                                )}
                                            </table>
                                        </div>
                                    </div>
                                </div>

                                {/* Related Claims */}
                                {Array.isArray(charge.claims) && charge.claims.length > 0 && (
                                    <div className="card shadow-sm border-0" style={{ borderRadius: '16px' }}>
                                        <div className="card-body">
                                            <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                                                <FiFileText /> Generated Claims
                                            </h6>
                                            <div className="table-responsive">
                                                <table className="table table-sm table-hover mb-0">
                                                    <thead>
                                                        <tr>
                                                            <th>Claim #</th>
                                                            <th>Status</th>
                                                            <th>Total Charge</th>
                                                            <th>Total Paid</th>
                                                            <th className="text-end">Action</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {charge.claims.map(cl => (
                                                            <tr key={cl.id}>
                                                                <td className="fw-semibold">{cl.claim_number}</td>
                                                                <td>
                                                                    <span className={`badge bg-soft-${CLAIM_STATUS_COLORS[cl.status] || 'secondary'} text-${CLAIM_STATUS_COLORS[cl.status] || 'secondary'} text-capitalize`}>
                                                                        {cl.status?.replace(/_/g, ' ')}
                                                                    </span>
                                                                </td>
                                                                <td>${Number(cl.total_charge || 0).toFixed(2)}</td>
                                                                <td>${Number(cl.total_paid || 0).toFixed(2)}</td>
                                                                <td className="text-end">
                                                                    <Link href={`/medical-billing/claims/${cl.id}`} className="btn btn-sm btn-outline-primary">
                                                                        Open Claim
                                                                    </Link>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </PermissionGuard>
    )
}

export default page
