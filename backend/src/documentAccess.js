export function canAccessSubmissionDocument(user, submission) {
    if (!user || !submission) return false;

    const userId = Number(user.id);
    if (user.role === 'admin') return true;
    if (user.role === 'company') return Number(submission.company_id) === userId;
    if (user.role === 'first_officer') {
        return submission.status === 'submitted' || Number(submission.first_officer_id) === userId;
    }
    if (user.role === 'final_officer') {
        return Number(submission.final_officer_id) === userId;
    }
    return false;
}

export function canAccessSubmission(user, submission) {
    const userID = Number()
}
